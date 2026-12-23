
const express=require('express'); const {Pool}=require('pg');
const app=express(); app.use(express.json());
const pool=new Pool({host:process.env.DB_HOST,port:process.env.DB_PORT,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});
async function initDb(){for(let i=0;i<10;i++){try{await pool.query(`CREATE TABLE IF NOT EXISTS notes(id SERIAL PRIMARY KEY,title TEXT NOT NULL,created_at TIMESTAMP DEFAULT NOW())`);return}catch(e){await new Promise(r=>setTimeout(r,2000))}}process.exit(1)}
app.get('/api/health',async(req,res)=>{try{await pool.query('SELECT 1');res.json({status:'healthy'})}catch{res.status(500).json({status:'unhealthy'})}});
app.get('/api/notes',async(req,res)=>{const r=await pool.query('SELECT * FROM notes ORDER BY id DESC');res.json(r.rows)});
app.post('/api/notes',async(req,res)=>{const{title}=req.body;if(!title)return res.status(400).json({error:'title is required'});const r=await pool.query('INSERT INTO notes(title) VALUES($1) RETURNING *',[title]);res.status(201).json(r.rows[0])});
app.delete('/api/notes/:id',async(req,res)=>{const r=await pool.query('DELETE FROM notes WHERE id=$1 RETURNING *',[req.params.id]);if(r.rowCount===0)return res.status(404).json({error:'note not found'});res.json({message:'note deleted'})});
initDb().then(()=>app.listen(process.env.PORT||3000,()=>console.log('Backend running')));
