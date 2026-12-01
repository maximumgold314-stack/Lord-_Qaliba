require("dotenv").config();
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
const DEFAULT_DATA_DIR = path.join(ROOT, "data");
const DEFAULT_UPLOAD_DIR = path.join(ROOT, "uploads");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : DEFAULT_DATA_DIR;
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : process.env.DATA_DIR
    ? path.join(DATA_DIR, "uploads")
    : DEFAULT_UPLOAD_DIR;
const DB_FILE = path.join(DATA_DIR, "content.json");
fs.mkdirSync(DATA_DIR, {recursive:true});
fs.mkdirSync(UPLOAD_DIR, {recursive:true});
if (!fs.existsSync(DB_FILE)) {
  const defaultDbFile = path.join(DEFAULT_DATA_DIR, "content.json");
  if (DATA_DIR !== DEFAULT_DATA_DIR && fs.existsSync(defaultDbFile)) fs.copyFileSync(defaultDbFile, DB_FILE);
  else fs.writeFileSync(DB_FILE, JSON.stringify({bio:"",logo:"",socials:{},gallery:[],releases:[],merch:[]}, null, 2));
}
if (UPLOAD_DIR !== DEFAULT_UPLOAD_DIR && fs.existsSync(DEFAULT_UPLOAD_DIR)) {
  const seedMarker = path.join(DATA_DIR, ".uploads-seeded");
  if (!fs.existsSync(seedMarker)) {
    for (const name of fs.readdirSync(DEFAULT_UPLOAD_DIR)) {
      const source = path.join(DEFAULT_UPLOAD_DIR, name);
      const destination = path.join(UPLOAD_DIR, name);
      if (fs.statSync(source).isFile() && !fs.existsSync(destination)) fs.copyFileSync(source, destination);
    }
    fs.writeFileSync(seedMarker, "");
  }
}

const readData = () => JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
const writeData = data => fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
const adminUser = process.env.ADMIN_USERNAME || "admin";
const adminPass = process.env.ADMIN_PASSWORD || "ChangeThisPassword123!";
const sessionSecret = process.env.SESSION_SECRET || "development-only-change-this-secret";
if (process.env.NODE_ENV === "production" && (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET)) {
  throw new Error("Set ADMIN_PASSWORD and SESSION_SECRET before starting in production.");
}
const passHash = bcrypt.hashSync(adminPass, 12);

app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:"1mb"}));
app.use(express.urlencoded({extended:true}));
app.use(session({
  name:"lq_admin_session",
  secret:sessionSecret,
  resave:false, saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:8*60*60*1000}
}));
app.use("/api/login", rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:true,legacyHeaders:false}));

const storage = multer.diskStorage({
 destination:(req,file,cb)=>cb(null,UPLOAD_DIR),
 filename:(req,file,cb)=>{
   const safe = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g,"-").slice(-90);
   cb(null,Date.now()+"-"+Math.random().toString(36).slice(2,8)+"-"+safe);
 }
});
const upload = multer({
 storage,
 limits:{fileSize:250*1024*1024},
 fileFilter:(req,file,cb)=>{
   const ok=/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|wav|ogg))$/.test(file.mimetype);
   cb(ok?null:new Error("Only JPG, PNG, WEBP, GIF, MP4, WEBM, MOV, MP3, WAV or OGG files are allowed."),ok);
 }
});
const signedIn=(req,res,next)=>req.session && req.session.admin ? next() : res.status(401).json({error:"Please sign in first."});

app.use("/uploads", express.static(UPLOAD_DIR, {maxAge:"1d"}));
app.get("/api/site-data",(req,res)=>{
 const d=readData();
 res.json({bio:d.bio,logo:d.logo,socials:d.socials,gallery:d.gallery,releases:d.releases,merch:d.merch||[]});
});
app.post("/api/login",async(req,res)=>{
 const {username,password}=req.body||{};
 if(username!==adminUser || typeof password!=="string" || !bcrypt.compareSync(password,passHash))
   return res.status(401).json({error:"Incorrect username or password."});
 req.session.regenerate(err=>{
   if(err)return res.status(500).json({error:"Could not start session."});
   req.session.admin=true;
   res.json({ok:true});
 });
});
app.post("/api/logout",signedIn,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/admin/session",(req,res)=>res.json({authenticated:!!(req.session&&req.session.admin)}));

app.put("/api/admin/content",signedIn,(req,res)=>{
 const d=readData();
 if(typeof req.body.bio==="string") d.bio=req.body.bio.slice(0,12000);
 if(req.body.socials && typeof req.body.socials==="object") {
   const allowed=["youtube","youtubeTopic","instagram","tiktok","facebook","x","spotify","appleMusic","audiomack"];
   for(const key of allowed) if(typeof req.body.socials[key]==="string") d.socials[key]=req.body.socials[key].trim().slice(0,500);
 }
 writeData(d); res.json({ok:true,data:d});
});
app.post("/api/admin/upload",signedIn,upload.single("file"),(req,res)=>{
 if(!req.file)return res.status(400).json({error:"Choose a file to upload."});
 const d=readData(); const url="/uploads/"+req.file.filename;
 const item={id:Date.now().toString(),url,name:req.file.originalname,type:req.file.mimetype,createdAt:new Date().toISOString()};
 if(req.body.kind==="logo") d.logo=url;
 else d.gallery.unshift(item);
 writeData(d); res.json({ok:true,url,item});
});
app.delete("/api/admin/gallery/:id",signedIn,(req,res)=>{
 const d=readData(); const item=d.gallery.find(x=>x.id===req.params.id);
 if(item){const f=path.join(UPLOAD_DIR,path.basename(item.url));if(fs.existsSync(f))fs.unlinkSync(f);}
 d.gallery=d.gallery.filter(x=>x.id!==req.params.id);writeData(d);res.json({ok:true});
});
app.post("/api/admin/releases",signedIn,(req,res)=>{
 const {title,description,releaseUrl,artworkUrl,postText}=req.body||{};
 if(!title || !releaseUrl)return res.status(400).json({error:"A song title and listening link are required."});
 const d=readData(); const release={id:Date.now().toString(),title:String(title).slice(0,160),description:String(description||"").slice(0,2000),releaseUrl:String(releaseUrl).slice(0,1000),artworkUrl:String(artworkUrl||"").slice(0,1000),postText:String(postText||"").slice(0,3000),createdAt:new Date().toISOString()};
 d.releases.unshift(release);writeData(d);res.json({ok:true,release});
});
app.delete("/api/admin/releases/:id",signedIn,(req,res)=>{
 const d=readData();d.releases=d.releases.filter(x=>x.id!==req.params.id);writeData(d);res.json({ok:true});
});

app.post("/api/admin/merch",signedIn,upload.single("image"),(req,res)=>{
 const {name,description,price,imageUrl,shopUrl}=req.body||{};
 if(!name || !shopUrl)return res.status(400).json({error:"A product name and shop/order link are required."});
 const d=readData();d.merch=d.merch||[];
 const item={id:Date.now().toString(),name:String(name).slice(0,140),description:String(description||"").slice(0,1200),price:String(price||"").slice(0,80),imageUrl:req.file?("/uploads/"+req.file.filename):String(imageUrl||"").slice(0,1000),shopUrl:String(shopUrl).slice(0,1000),createdAt:new Date().toISOString()};
 d.merch.unshift(item);writeData(d);res.json({ok:true,item});
});
app.delete("/api/admin/merch/:id",signedIn,(req,res)=>{
 const d=readData();d.merch=(d.merch||[]).filter(x=>x.id!==req.params.id);writeData(d);res.json({ok:true});
});

// Serve the admin dashboard assets from the project root.
// admin.html references these as /admin.css and /admin.js.
app.get("/admin.css", (req,res)=>res.sendFile(path.join(ROOT,"admin.css")));
app.get("/admin.js", (req,res)=>res.sendFile(path.join(ROOT,"admin.js")));

app.use(express.static(path.join(ROOT,"public")));
app.get("/admin",(req,res)=>res.sendFile(path.join(ROOT,"admin.html")));
app.use((err,req,res,next)=>{console.error(err);res.status(400).json({error:err.message||"Request failed."});});
app.listen(PORT,()=>console.log(`Lord Qaliba site running at http://localhost:${PORT}`));
