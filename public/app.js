// app.js - frontend for MySQL-backed server with themes
document.addEventListener('DOMContentLoaded', ()=>{
  const loginForm = document.getElementById('loginForm');
  const main = document.getElementById('main');
  const bikesDiv = document.getElementById('bikes');
  const bikeSelect = document.getElementById('bikeSelect');
  const bookBtn = document.getElementById('bookBtn');
  const historyDiv = document.getElementById('history');
  const trackId = document.getElementById('trackId');
  const startTrack = document.getElementById('startTrack');
  const stopTrack = document.getElementById('stopTrack');
  const trackingInfo = document.getElementById('trackingInfo');
  const goAdmin = document.getElementById('goAdmin');
  const logout = document.getElementById('logout');
  const app = document.getElementById('app');
  const themeButtons = document.querySelectorAll('.theme-panel button');

  themeButtons.forEach(btn=> btn.addEventListener('click', ()=>{
    app.className = 'page ' + btn.dataset.theme;
  }));

  loginForm.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const res = await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    const d = await res.json();
    if(!d.ok) return alert('login failed');
    loginForm.classList.add('hidden');
    main.classList.remove('hidden');
    loadBikes(); loadHistory();
  });

  goAdmin.addEventListener('click', ()=> location.href='/admin.html');
  logout.addEventListener('click', ()=> location.reload());

  async function loadBikes(){
    const res = await fetch('/api/bikes'); const d = await res.json();
    bikesDiv.innerHTML=''; bikeSelect.innerHTML='';
    d.bikes.forEach(b=>{
      const el = document.createElement('div'); el.className='bike';
      el.innerHTML = `<strong>${b.brand} ${b.model}</strong><div>₹${b.rate}/hr</div>`;
      bikesDiv.appendChild(el);
      const opt = document.createElement('option'); opt.value=b.id; opt.text=`${b.brand} ${b.model} — ₹${b.rate}/hr`; bikeSelect.appendChild(opt);
    });
  }

  bookBtn.addEventListener('click', async ()=>{
    const bikeId = bikeSelect.value; const hours = document.getElementById('hours').value||1; const paymentMethod = document.getElementById('paymentMethod').value;
    const email = document.getElementById('email').value;
    const res = await fetch('/api/bookings', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({userEmail:email,bikeId,durationHours:hours,paymentMethod})});
    const d = await res.json();
    if(!d.ok) return alert('booking failed');
    alert('Booking created: '+d.booking.id + '\nAmount: ₹'+d.payment.amount + '\nScan QR to pay: ' + d.payment.qrUrl);
    document.getElementById('trackId').value = d.booking.id;
    loadHistory();
  });

  async function loadHistory(){
    const res = await fetch('/api/bookings'); const d = await res.json();
    historyDiv.innerHTML='';
    d.bookings.forEach(b=>{
      const div = document.createElement('div');
      div.innerHTML = `<strong>${b.id}</strong> ${b.userEmail} — ₹${b.amount} — ${b.status} <button data-id="${b.id}" class="pay">Confirm Pay</button> <button data-id="${b.id}" class="bill">Bill</button>`;
      historyDiv.appendChild(div);
    });
    document.querySelectorAll('.pay').forEach(btn=> btn.addEventListener('click', async ()=> { await fetch('/api/bookings/'+btn.dataset.id+'/confirm',{method:'POST'}); loadHistory(); }));
    document.querySelectorAll('.bill').forEach(btn=> btn.addEventListener('click', ()=> window.open('/api/bookings/'+btn.dataset.id+'/bill','_blank')));
  }

  // Map
  const map = L.map('map').setView([12.97,77.59],12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
  let marker=null; let poller=null;
  async function poll(id){
    try{
      const res = await fetch('/api/bookings/'+encodeURIComponent(id)+'/location');
      const d = await res.json();
      if(!d.ok) throw new Error('no loc');
      const loc = d.location;
      trackingInfo.innerText = `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)} @ ${new Date(loc.timestamp).toLocaleTimeString()}`;
      if(!marker) marker = L.marker([loc.lat,loc.lng]).addTo(map); else marker.setLatLng([loc.lat,loc.lng]);
      map.setView([loc.lat,loc.lng],14);
    }catch(e){ trackingInfo.innerText='tracking error'; }
  }

  startTrack.addEventListener('click', ()=>{
    const id = trackId.value.trim(); if(!id) return alert('enter id'); if(poller) clearInterval(poller); poll(id); poller=setInterval(()=>poll(id),4000);
  });
  stopTrack.addEventListener('click', ()=>{ if(poller) { clearInterval(poller); poller=null; trackingInfo.innerText='Stopped'; } });
});
