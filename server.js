// server.js - Node + Express + MySQL (uses mysql2)
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const bodyParser = require('body-parser');
const mysql = require('mysql2/promise');

// MySQL connection (edit if needed)
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASS = process.env.DB_PASS || '';
const DB_NAME = process.env.DB_NAME || 'bike_rental_db';

const poolPromise = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASS,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

async function initDB(){
  const pool = poolPromise;
  await pool.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`;`);
  await pool.query(`USE \`${DB_NAME}\`;`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      email VARCHAR(200) PRIMARY KEY,
      password VARCHAR(200),
      role VARCHAR(20)
    ) ENGINE=InnoDB;
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bikes (
      id VARCHAR(64) PRIMARY KEY,
      brand VARCHAR(100),
      model VARCHAR(100),
      rate DECIMAL(10,2),
      available BOOLEAN DEFAULT TRUE,
      image VARCHAR(255)
    ) ENGINE=InnoDB;
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id VARCHAR(64) PRIMARY KEY,
      userEmail VARCHAR(200),
      bikeId VARCHAR(64),
      bikeModel VARCHAR(100),
      amount DECIMAL(10,2),
      durationHours INT,
      status VARCHAR(20),
      paymentMethod VARCHAR(50),
      createdAt DATETIME,
      paidAt DATETIME
    ) ENGINE=InnoDB;
  `);
  // Insert default admin if not exists
  await pool.query(`INSERT IGNORE INTO users (email,password,role) VALUES ('admin@example.com','admin','admin')`);
}

const UPLOAD_DIR = path.join(__dirname,'uploads');
if(!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const storage = multer.diskStorage({
  destination: function(req,file,cb){ cb(null, UPLOAD_DIR); },
  filename: function(req,file,cb){ cb(null, Date.now() + '-' + Math.round(Math.random()*1e6) + path.extname(file.originalname)); }
});
const upload = multer({ storage });

const app = express();
app.use(cors());
app.use(express.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname,'public')));

app.get('/api/ping', (req,res)=> res.json({ok:true}));

// init DB then start server
initDB().then(()=> console.log('DB initialized')).catch(err=>{ console.error('DB init error', err); });

// Login
app.post('/api/login', async (req,res)=>{
  const { email, password } = req.body;
  try{
    const [rows] = await poolPromise.query(`SELECT email,role FROM \`${DB_NAME}\`.users WHERE email=? AND password=?`, [email,password]);
    if(rows.length===0) return res.json({ok:false, error:'invalid'});
    return res.json({ok:true, user: rows[0]});
  }catch(e){ return res.status(500).json({ok:false, error:e.message}); }
});

// Bikes CRUD
app.get('/api/bikes', async (req,res)=>{
  try{
    const [rows] = await poolPromise.query(`SELECT * FROM \`${DB_NAME}\`.bikes`);
    res.json({ok:true, bikes: rows});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

app.post('/api/admin/bikes', upload.single('image'), async (req,res)=>{
  try{
    const { brand, model, rate } = req.body;
    if(!model || !rate) return res.status(400).json({ok:false, error:'missing'});
    const id = 'bk'+Date.now();
    const image = req.file ? req.file.filename : null;
    await poolPromise.query(`INSERT INTO \`${DB_NAME}\`.bikes (id,brand,model,rate,available,image) VALUES (?,?,?,?,1,?)`, [id,brand,model,Number(rate),image]);
    res.json({ok:true, bike:{id,brand,model,rate,image}});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

app.delete('/api/admin/bikes/:id', async (req,res)=>{
  try{
    const id = req.params.id;
    // remove image filename first
    const [rows] = await poolPromise.query(`SELECT image FROM \`${DB_NAME}\`.bikes WHERE id=?`, [id]);
    if(rows.length) {
      const img = rows[0].image;
      if(img){ const p = path.join(UPLOAD_DIR, img); if(fs.existsSync(p)) fs.unlinkSync(p); }
    }
    await poolPromise.query(`DELETE FROM \`${DB_NAME}\`.bikes WHERE id=?`, [id]);
    res.json({ok:true});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

// Bookings
app.post('/api/bookings', async (req,res)=>{
  try{
    const { userEmail, bikeId, durationHours, paymentMethod } = req.body;
    if(!userEmail || !bikeId || !durationHours) return res.status(400).json({ok:false});
    const [[bike]] = await poolPromise.query(`SELECT * FROM \`${DB_NAME}\`.bikes WHERE id=?`, [bikeId]);
    if(!bike) return res.status(404).json({ok:false, error:'bike not found'});
    const amount = parseFloat(bike.rate) * Number(durationHours);
    const id = 'bkng'+Date.now();
    await poolPromise.query(`INSERT INTO \`${DB_NAME}\`.bookings (id,userEmail,bikeId,bikeModel,amount,durationHours,status,paymentMethod,createdAt) VALUES (?,?,?,?,?,?,?,?,NOW())`, [id,userEmail,bikeId,bike.model,amount,Number(durationHours),'pending',paymentMethod||'upi']);
    const upiId = 'bikerental@upi';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('BikeRental')}&am=${encodeURIComponent(amount)}&cu=INR&tn=${encodeURIComponent('Booking '+id)}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;
    res.json({ok:true, booking:{id,userEmail,bikeId,amount}, payment:{upiUri,qrUrl,amount}});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

app.get('/api/bookings', async (req,res)=>{
  try{
    const [rows] = await poolPromise.query(`SELECT * FROM \`${DB_NAME}\`.bookings ORDER BY createdAt DESC`);
    res.json({ok:true, bookings: rows});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

app.post('/api/bookings/:id/confirm', async (req,res)=>{
  try{
    const id = req.params.id;
    await poolPromise.query(`UPDATE \`${DB_NAME}\`.bookings SET status='paid', paidAt=NOW() WHERE id=?`, [id]);
    res.json({ok:true});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

// Print bill (HTML)
app.get('/api/bookings/:id/bill', async (req,res)=>{
  try{
    const id = req.params.id;
    const [[b]] = await poolPromise.query(`SELECT * FROM \`${DB_NAME}\`.bookings WHERE id=?`, [id]);
    if(!b) return res.status(404).send('Not found');
    const html = `
    <html><head><meta charset="utf-8"><title>Bill ${b.id}</title></head><body>
    <h1>Bike Rental — Bill</h1>
    <p><strong>Booking:</strong> ${b.id}</p>
    <p><strong>User:</strong> ${b.userEmail}</p>
    <p><strong>Bike:</strong> ${b.bikeModel} (${b.bikeId})</p>
    <p><strong>Duration (hrs):</strong> ${b.durationHours}</p>
    <p><strong>Amount:</strong> ₹${b.amount}</p>
    <p><strong>Status:</strong> ${b.status}</p>
    <p><em>Generated: ${new Date().toLocaleString()}</em></p>
    <button onclick="window.print()">Print</button>
    </body></html>`;
    res.send(html);
  }catch(e){ res.status(500).send(e.message); }
});

// Live-tracking: simulated deterministic if no device updates
app.get('/api/bookings/:id/location', async (req,res)=>{
  try{
    const id = req.params.id;
    // if device updates stored? We are not storing locations in this MySQL variant to keep schema simple.
    // fallback deterministic movement:
    let seed=0; for(let i=0;i<id.length;i++) seed+=id.charCodeAt(i);
    const baseLat = 12.9 + (seed % 10) * 0.1;
    const baseLng = 77.5 + (seed % 10) * 0.1;
    const t = Math.floor(Date.now()/5000);
    const lat = baseLat + Math.sin(t + (seed%7))*0.005;
    const lng = baseLng + Math.cos(t + (seed%5))*0.005;
    res.json({ok:true, location:{lat,lng,timestamp:new Date().toISOString(),bookingId:id}});
  }catch(e){ res.status(500).json({ok:false,error:e.message}); }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, ()=> console.log(`Server listening on http://localhost:${PORT}`));
