(()=>{
  const form=document.getElementById('webu-review-form');
  const en=(form?.elements.language.value||document.documentElement.lang)==='en';
  const t=(sk,e)=>en?e:sk;
  const section=document.querySelector('.webu-review-cta')||document.getElementById('reviews');
  if(section){
    fetch('/reviews/public',{headers:{Accept:'application/json'},cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
      if(!Array.isArray(data.reviews)||!data.reviews.length)return;
      const list=document.createElement('div');list.className='wrap webu-published-reviews';
      const title=document.createElement('h3');title.textContent=t('Overené recenzie klientov','Verified customer reviews');list.append(title);
      for(const review of data.reviews){
        const article=document.createElement('article'),stars=document.createElement('p'),quote=document.createElement('blockquote'),name=document.createElement('strong');
        const rating=Number(review.rating);if(!Number.isInteger(rating)||rating<1||rating>5)continue;
        stars.className='webu-published-stars';stars.textContent='★'.repeat(rating)+'☆'.repeat(5-rating);stars.setAttribute('aria-label',rating+' / 5');
        quote.textContent=review.message;name.textContent=review.name;
        article.append(stars,quote,name);list.append(article);
      }
      section.append(list);
    }).catch(()=>{});
  }
  if(!form)return;
  const status=form.querySelector('.review-status'),button=form.querySelector('button[type="submit"]');
  let pending=false, id=crypto.randomUUID();
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(pending||!form.reportValidity())return;
    const payload=Object.fromEntries(new FormData(form));if(payload.botcheck)return;
    delete payload.access_key;delete payload.subject;delete payload.from_name;
    payload.name=payload.name.trim();payload.message=payload.message.trim();payload.project=payload.project.trim();
    if(!payload.name||payload.message.length<10){status.textContent=t('Vyplňte meno a recenziu (aspoň 10 znakov).','Enter your name and at least 10 characters of feedback.');return;}
    payload.publication_consent=form.elements.publication_consent.checked?'yes':'no';payload.review_id=id;
    pending=true;button.disabled=true;button.textContent=t('Odosielam…','Sending…');status.textContent='';
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
    try{
      const response=await fetch('/reviews/submit',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
      const data=await response.json();if(!response.ok||data.success!==true)throw Error();
      form.reset();id=crypto.randomUUID();status.textContent=t('Ďakujeme! Vaša recenzia bola uložená na schválenie.','Thank you! Your review has been saved for approval.');
    }catch{status.textContent=t('Odoslanie sa nepodarilo potvrdiť. Vaša recenzia zostala vo formulári. Skúste znova alebo napíšte na info@webu.sk.','We could not confirm submission. Your feedback remains in the form. Try again or email info@webu.sk.');}
    finally{clearTimeout(timeout);pending=false;button.disabled=false;button.textContent=t('Odoslať recenziu','Submit review');}
  });
})();