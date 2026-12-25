(function(){
  const cfg = (window.MEATFEST_CONFIG||{});
  const apiBaseUrl = (cfg.apiBaseUrl||'').replace(/\/$/,'');
  const PHONE = '(614) 653-6410';

  function setStatus(el, msg){
    el.textContent = msg||'';
    el.hidden = !msg;
  }

  function validateEmail(email){
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function setFieldError(input, msg){
    const id = input.id + '-error';
    let note = document.getElementById(id);
    if(!msg){
      if(note) note.remove();
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      return;
    }
    if(!note){
      note = document.createElement('span');
      note.id = id;
      note.className = 'field-error';
      input.after(note);
    }
    note.textContent = msg;
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby', id);
  }

  function fieldProblem(input){
    const value = input.value.trim();
    if(input.required && !value){
      return { name:'Please enter your name.', email:'Please enter your email address.', message:'Please tell us what you need.' }[input.name] || 'Please fill in this field.';
    }
    if(input.type === 'email' && value && !validateEmail(value)) return 'Please enter a valid email address.';
    return '';
  }

  // Marks every bad field and moves the customer to the first one.
  function validate(form){
    let first = null;
    form.querySelectorAll('input[required], textarea[required]').forEach(input=>{
      const problem = fieldProblem(input);
      setFieldError(input, problem);
      if(problem && !first) first = input;
    });
    if(first){
      first.focus({ preventScroll:true });
      first.scrollIntoView({ block:'center' });
    }
    return !first;
  }

  function showConfirmation(form, kind){
    const box = document.createElement('div');
    box.className = 'panel confirmation';
    box.tabIndex = -1;
    const title = document.createElement('h2');
    title.textContent = 'Thanks! We got your ' + (kind === 'request' ? 'request.' : 'message.');
    const body = document.createElement('p');
    body.textContent = 'We will get back to you soon. If it is urgent, call us at ' + PHONE + '.';
    box.append(title, body);
    form.replaceWith(box);
    box.focus({ preventScroll:true });
    box.scrollIntoView({ block:'center' });
  }

  async function submitForm(form, kind, status){
    const fd = new FormData(form);
    const payload = {
      type: kind,
      name: (fd.get('name')||'').trim(),
      email: (fd.get('email')||'').trim(),
      phone: fd.get('phone')||'',
      eventDate: fd.get('eventDate')||'',
      eventLocation: fd.get('eventLocation')||'',
      eventType: fd.get('eventType')||'',
      headcount: fd.get('headcount')||'',
      message: (fd.get('message')||'').trim(),
      honeypot: fd.get('website')||''
    };

    // Honeypot check - if filled, it's likely a bot
    if(payload.honeypot) return;

    setStatus(status,'');
    if(!validate(form)) return;

    const failed = 'Sorry, that did not go through. Please try again or call us at ' + PHONE + '.';
    if(!apiBaseUrl){
      setStatus(status, failed);
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const label = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    try{
      const res = await fetch(apiBaseUrl + '/submit',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      });
      if(!res.ok){
        const data = await res.json().catch(()=>({}));
        const err = new Error('Request failed with ' + res.status);
        // A 400 says what the customer needs to change.
        if(res.status === 400) err.shown = data.message;
        if(res.status === 429) err.shown = 'We are getting a lot of requests. Please wait a minute and try again.';
        throw err;
      }
      showConfirmation(form, kind);
    }catch(err){
      console.error(err);
      setStatus(status, err.shown || failed);
      submitBtn.disabled = false;
      submitBtn.textContent = label;
    }
  }

  function bindForm(id, kind){
    const form = document.getElementById(id);
    if(!form) return;

    // Sits next to the submit button so it is on screen when it appears.
    const status = document.createElement('div');
    status.className = 'notice error';
    status.setAttribute('role','alert');
    status.hidden = true;
    form.querySelector('.form-actions').before(status);

    form.addEventListener('input', (e)=>{
      if(e.target.getAttribute('aria-invalid')) setFieldError(e.target, fieldProblem(e.target));
    });
    form.addEventListener('submit', (e)=>{
      e.preventDefault();
      submitForm(form, kind, status);
    });
  }

  // Earliest selectable event date is today in the visitor's time zone.
  const eventDate = document.getElementById('eventDate');
  if(eventDate){
    const now = new Date();
    eventDate.min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
  }

  document.addEventListener('DOMContentLoaded', function(){
    bindForm('request-form','request');
    bindForm('contact-form','contact');
  });
})();
