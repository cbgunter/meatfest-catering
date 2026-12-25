const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');
const { DynamoDBClient, PutItemCommand } = require('@aws-sdk/client-dynamodb');
const { randomUUID } = require('crypto');

const ses = new SESv2Client({});
const ddb = new DynamoDBClient({});

const TABLE_NAME = process.env.TABLE_NAME;
const TO_EMAIL = process.env.TO_EMAIL;
const FROM_EMAIL = process.env.FROM_EMAIL;

function corsHeaders(){
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'OPTIONS,POST'
  };
}

function response(statusCode, body){
  return { statusCode, headers: corsHeaders(), body: JSON.stringify(body) };
}

function sanitize(s){
  if(typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001F\u007F]/g,'').trim();
}

// Longest accepted value per field. The forms set the same maxlength.
const LIMITS = { name: 100, email: 254, phone: 30, eventDate: 10, eventLocation: 200, eventType: 40, headcount: 6, message: 5000 };

// The auto-reply repeats the name to whatever address was entered, so a link
// there would let anyone send their own advertising from this domain.
const LINK = /:\/\/|www\.|@|[\p{L}\p{N}-]\.\p{L}{2,}/iu;

function problemWith(fields){
  if(!fields.name || !fields.email) return 'Name and email are required.';
  if(Object.keys(LIMITS).some(key => fields[key].length > LIMITS[key])) return 'One of your answers is too long. Please shorten it.';
  if(!/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/.test(fields.email)) return 'Please enter a valid email address.';
  if(LINK.test(fields.name)) return 'Please enter just your name, without links or web addresses.';
  if(fields.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(fields.eventDate)) return 'Please choose a valid event date.';
  return '';
}

// CloudWatch turns this log line into the metric that the email alarm watches.
function countEmailFailure(){
  process.stdout.write(JSON.stringify({
    _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: 'Meatfest', Dimensions: [[]], Metrics: [{ Name: 'EmailFailures', Unit: 'Count' }] }] },
    EmailFailures: 1
  }) + '\n');
}

exports.submit = async (event) => {
  if(event.requestContext && event.requestContext.http && event.requestContext.http.method === 'OPTIONS'){
    return { statusCode: 204, headers: corsHeaders(), body: '' };
  }

  let payload = {};
  try{
    payload = JSON.parse(event.body || '{}') || {};
  }catch{
    return response(400, { message: 'Invalid JSON' });
  }

  const type = payload.type === 'request' ? 'request' : 'contact';
  const name = sanitize(payload.name);
  const email = sanitize(payload.email);
  const phone = sanitize(payload.phone);
  const eventDate = sanitize(payload.eventDate);
  const eventLocation = sanitize(payload.eventLocation);
  const eventType = sanitize(payload.eventType);
  const headcount = sanitize(String(payload.headcount||''));
  const message = sanitize(payload.message);

  const problem = problemWith({ name, email, phone, eventDate, eventLocation, eventType, headcount, message });
  if(problem){
    return response(400, { message: problem });
  }

  const id = randomUUID();
  const createdAt = new Date().toISOString();

  const item = {
    id: { S: id },
    createdAt: { S: createdAt },
    type: { S: type },
    name: { S: name },
    email: { S: email },
    phone: { S: phone },
    eventDate: { S: eventDate },
    eventLocation: { S: eventLocation },
    eventType: { S: eventType },
    headcount: { S: headcount },
    message: { S: message }
  };

  try{
    await ddb.send(new PutItemCommand({ TableName: TABLE_NAME, Item: item }));
  }catch(err){
    console.error('DDB error', err);
    return response(500, { message: 'Could not save your request.' });
  }

  // Email to business owner
  const subject = type === 'request' ? `New Catering Request from ${name}` : `New Contact from ${name}`;
  const text = [
    `Type: ${type}`,
    `Created: ${createdAt}`,
    `Name: ${name}`,
    `Email: ${email}`,
    phone ? `Phone: ${phone}` : null,
    eventDate ? `Event Date: ${eventDate}` : null,
    eventLocation ? `Event Location: ${eventLocation}` : null,
    eventType ? `Event Type: ${eventType}` : null,
    headcount ? `Headcount: ${headcount}` : null,
    '',
    'Message:',
    message || '(none)'
  ].filter(Boolean).join('\n');

  // Auto-responder email to customer
  const autoReplySubject = type === 'request'
    ? 'Thanks for your catering request!'
    : 'Thanks for contacting Meatfest Catering!';

  const autoReplyText = `Hi ${name},

Thanks for reaching out to Meatfest Catering! We've received your ${type === 'request' ? 'catering request' : 'message'} and will get back to you within 1 business day.

${type === 'request' && eventDate ? `We'll be in touch soon about your event on ${eventDate}.` : ''}

In the meantime, if you have urgent questions, feel free to call us at (614) 653-6410 (Mon-Fri 9am-6pm EST).

Thanks for considering Meatfest Catering for your event!

Best regards,
The Meatfest Catering Team
Columbus, Ohio

---
This is an automated confirmation. Please do not reply to this email.`;

  try{
    // Send notification to business owner
    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL,
      Destination: { ToAddresses: [TO_EMAIL] },
      Content: {
        Simple: {
          Subject: { Data: subject },
          Body: { Text: { Data: text } }
        }
      }
    }));

    // Send auto-reply to customer
    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Data: autoReplySubject },
          Body: { Text: { Data: autoReplyText } }
        }
      }
    }));
  }catch(err){
    console.error('SES error', err);
    countEmailFailure();
    // Still return success to not leak email failures to users
  }

  return response(200, { message: 'Submitted' });
};
