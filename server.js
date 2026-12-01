require("dotenv").config();
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const {createClient} = require("@supabase/supabase-js");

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
const adminPass = process.env.ADMIN_PASSWORD;
const sessionSecret = process.env.SESSION_SECRET || "development-only-change-this-secret";
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseBucket = process.env.SUPABASE_BUCKET || "site-uploads";
const supabase = supabaseUrl && supabaseServiceRoleKey
  ? createClient(supabaseUrl, supabaseServiceRoleKey, {auth:{autoRefreshToken:false,persistSession:false}})
  : null;
if (Boolean(supabaseUrl) !== Boolean(supabaseServiceRoleKey)) {
  throw new Error("Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
}
if (!adminPass || adminPass === "replace-with-a-unique-password") {
  throw new Error("Set a unique ADMIN_PASSWORD before starting the website.");
}
if (process.env.NODE_ENV === "production" && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === "replace-this-with-a-long-random-secret" || !supabase)) {
  throw new Error("Set SESSION_SECRET, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY before starting in production.");
}
const passHash = bcrypt.hashSync(adminPass, 12);
const MAX_UPLOAD_SIZE = 50 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime","audio/mpeg","audio/mp4","audio/wav","audio/ogg"];

const asyncRoute = handler => (req,res,next)=>Promise.resolve(handler(req,res,next)).catch(next);
const publicStorageUrl = filename => supabase.storage.from(supabaseBucket).getPublicUrl(filename).data.publicUrl;

async function loadData() {
  if (!supabase) return readData();
  const {data,error}=await supabase.from("site_content").select("content").eq("id","main").maybeSingle();
  if (error) throw new Error(`Could not read site content from Supabase: ${error.message}`);
  if (!data) throw new Error("Site content has not been initialized in Supabase.");
  return data.content;
}

async function saveData(content) {
  if (!supabase) return writeData(content);
  const {error}=await supabase.from("site_content").upsert(
    {id:"main",content,updated_at:new Date().toISOString()},
    {onConflict:"id"}
  );
  if (error) throw new Error(`Could not save site content to Supabase: ${error.message}`);
}

function contentTypeFor(filename) {
  const extension=path.extname(filename).toLowerCase();
  return ({
    ".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".webp":"image/webp",".gif":"image/gif",
    ".mp4":"video/mp4",".webm":"video/webm",".mov":"video/quicktime",
    ".mp3":"audio/mpeg",".m4a":"audio/mp4",".wav":"audio/wav",".ogg":"audio/ogg"
  })[extension]||"application/octet-stream";
}

async function uploadSeedAsset(url) {
  if (typeof url!=="string" || !url.startsWith("/uploads/")) return url;
  const filename=decodeURIComponent(url.slice("/uploads/".length));
  if (path.basename(filename)!==filename) throw new Error(`Invalid seeded upload path: ${url}`);
  const source=path.join(DEFAULT_UPLOAD_DIR,filename);
  if (!fs.existsSync(source)) throw new Error(`Seed media file is missing: ${filename}`);
  const {error}=await supabase.storage.from(supabaseBucket).upload(
    filename,fs.readFileSync(source),{contentType:contentTypeFor(filename),upsert:true}
  );
  if (error) throw new Error(`Could not copy seed media ${filename} to Supabase: ${error.message}`);
  return publicStorageUrl(filename);
}

async function initializeSupabase() {
  const {data:bucket,error:bucketError}=await supabase.storage.getBucket(supabaseBucket);
  if (bucketError && String(bucketError.statusCode)!=="404") {
    throw new Error(`Could not access Supabase Storage bucket "${supabaseBucket}": ${bucketError.message}`);
  }
  if (bucketError) {
    const {error}=await supabase.storage.createBucket(supabaseBucket,{
      public:true,fileSizeLimit:MAX_UPLOAD_SIZE,allowedMimeTypes:ALLOWED_MIME_TYPES
    });
    if (error) throw new Error(`Could not create Supabase Storage bucket "${supabaseBucket}": ${error.message}`);
  } else if (!bucket.public || Number(bucket.file_size_limit)!==MAX_UPLOAD_SIZE) {
    const {error}=await supabase.storage.updateBucket(supabaseBucket,{
      public:true,fileSizeLimit:MAX_UPLOAD_SIZE,allowedMimeTypes:ALLOWED_MIME_TYPES
    });
    if (error) throw new Error(`Could not configure Supabase Storage bucket "${supabaseBucket}": ${error.message}`);
  }

  const {data:existing,error}=await supabase.from("site_content").select("id").eq("id","main").maybeSingle();
  if (error) throw new Error(`Could not initialize Supabase site content: ${error.message}`);
  if (existing) return;

  const content=readData();
  content.logo=await uploadSeedAsset(content.logo);
  for (const item of content.gallery||[]) item.url=await uploadSeedAsset(item.url);
  for (const item of content.releases||[]) item.artworkUrl=await uploadSeedAsset(item.artworkUrl);
  for (const item of content.merch||[]) item.imageUrl=await uploadSeedAsset(item.imageUrl);
  await saveData(content);
}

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

const makeFilename = originalname => {
 const safe = path.basename(originalname).replace(/[^a-zA-Z0-9._-]/g,"-").slice(-90);
 return Date.now()+"-"+Math.random().toString(36).slice(2,8)+"-"+safe;
};
const storage = supabase ? multer.memoryStorage() : multer.diskStorage({
 destination:(req,file,cb)=>cb(null,UPLOAD_DIR),
 filename:(req,file,cb)=>cb(null,makeFilename(file.originalname))
});
const upload = multer({
 storage,
 limits:{fileSize:MAX_UPLOAD_SIZE},
 fileFilter:(req,file,cb)=>{
  const ok=ALLOWED_MIME_TYPES.includes(file.mimetype);
  const error=ok?null:Object.assign(new Error("Only JPG, PNG, WEBP, GIF, MP4, WEBM, MOV, MP3, WAV or OGG files are allowed."),{status:400});
  cb(error,ok);
 }
});
async function storeUpload(file) {
 const filename=file.filename||makeFilename(file.originalname);
 if (supabase) {
   const {error}=await supabase.storage.from(supabaseBucket).upload(
     filename,file.buffer,{contentType:file.mimetype,upsert:false}
   );
   if (error) throw new Error(`Could not upload file to Supabase Storage: ${error.message}`);
   return {filename,url:publicStorageUrl(filename)};
 }
 return {filename,url:"/uploads/"+filename};
}

function getStoragePath(url) {
 if (typeof url!=="string") return null;
 if (url.startsWith("/uploads/")) {
   const filename=decodeURIComponent(url.slice("/uploads/".length));
   return path.basename(filename)===filename?filename:null;
 }
 if (!supabase) return null;
 try {
   const marker=`/storage/v1/object/public/${supabaseBucket}/`;
   const pathname=new URL(url).pathname;
   if (!pathname.startsWith(marker)) return null;
   const filename=decodeURIComponent(pathname.slice(marker.length));
   return path.basename(filename)===filename?filename:null;
 } catch {
   return null;
 }
}

async function removeUpload(url) {
 const filename=getStoragePath(url);
 if (!filename) return;
 if (supabase) {
   const {error}=await supabase.storage.from(supabaseBucket).remove([filename]);
   if (error) throw new Error(`Could not remove media from Supabase Storage: ${error.message}`);
   return;
 }
 const file=path.join(UPLOAD_DIR,filename);
 if (fs.existsSync(file)) fs.unlinkSync(file);
}
const signedIn=(req,res,next)=>req.session && req.session.admin ? next() : res.status(401).json({error:"Please sign in first."});

app.use("/uploads", express.static(UPLOAD_DIR, {maxAge:"1d"}));
app.get("/api/site-data",asyncRoute(async(req,res)=>{
 const d=await loadData();
 res.json({bio:d.bio,logo:d.logo,socials:d.socials,gallery:d.gallery,releases:d.releases,merch:d.merch||[]});
}));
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

app.put("/api/admin/content",signedIn,asyncRoute(async(req,res)=>{
 const d=await loadData();
 if(typeof req.body.bio==="string") d.bio=req.body.bio.slice(0,12000);
 if(req.body.socials && typeof req.body.socials==="object") {
   const allowed=["youtube","youtubeTopic","instagram","tiktok","facebook","x","spotify","appleMusic","audiomack"];
   for(const key of allowed) if(typeof req.body.socials[key]==="string") d.socials[key]=req.body.socials[key].trim().slice(0,500);
 }
 await saveData(d); res.json({ok:true,data:d});
}));
app.post("/api/admin/upload",signedIn,upload.single("file"),asyncRoute(async(req,res)=>{
 if(!req.file)return res.status(400).json({error:"Choose a file to upload."});
 const d=await loadData();
 const stored=await storeUpload(req.file);
 const item={id:Date.now().toString(),url:stored.url,name:req.file.originalname,type:req.file.mimetype,createdAt:new Date().toISOString()};
 if(req.body.kind==="logo") d.logo=stored.url;
 else d.gallery.unshift(item);
 await saveData(d); res.json({ok:true,url:stored.url,item});
}));
app.delete("/api/admin/gallery/:id",signedIn,asyncRoute(async(req,res)=>{
 const d=await loadData(); const item=d.gallery.find(x=>x.id===req.params.id);
 d.gallery=d.gallery.filter(x=>x.id!==req.params.id); await saveData(d);
 if(item) await removeUpload(item.url);
 res.json({ok:true});
}));
app.post("/api/admin/releases",signedIn,asyncRoute(async(req,res)=>{
 const {title,description,releaseUrl,artworkUrl,postText}=req.body||{};
 if(!title || !releaseUrl)return res.status(400).json({error:"A song title and listening link are required."});
 const d=await loadData(); const release={id:Date.now().toString(),title:String(title).slice(0,160),description:String(description||"").slice(0,2000),releaseUrl:String(releaseUrl).slice(0,1000),artworkUrl:String(artworkUrl||"").slice(0,1000),postText:String(postText||"").slice(0,3000),createdAt:new Date().toISOString()};
 d.releases.unshift(release);await saveData(d);res.json({ok:true,release});
}));
app.delete("/api/admin/releases/:id",signedIn,asyncRoute(async(req,res)=>{
 const d=await loadData();d.releases=d.releases.filter(x=>x.id!==req.params.id);await saveData(d);res.json({ok:true});
}));

app.post("/api/admin/merch",signedIn,upload.single("image"),asyncRoute(async(req,res)=>{
 const {name,description,price,imageUrl,shopUrl}=req.body||{};
 if(!name || !shopUrl)return res.status(400).json({error:"A product name and shop/order link are required."});
 const d=await loadData();d.merch=d.merch||[];
 const stored=req.file?await storeUpload(req.file):null;
 const item={id:Date.now().toString(),name:String(name).slice(0,140),description:String(description||"").slice(0,1200),price:String(price||"").slice(0,80),imageUrl:stored?stored.url:String(imageUrl||"").slice(0,1000),shopUrl:String(shopUrl).slice(0,1000),createdAt:new Date().toISOString()};
 d.merch.unshift(item);await saveData(d);res.json({ok:true,item});
}));
app.delete("/api/admin/merch/:id",signedIn,asyncRoute(async(req,res)=>{
 const d=await loadData();d.merch=(d.merch||[]).filter(x=>x.id!==req.params.id);await saveData(d);res.json({ok:true});
}));

// Serve the admin dashboard assets from the project root.
// admin.html references these as /admin.css and /admin.js.
app.get("/admin.css", (req,res)=>res.sendFile(path.join(ROOT,"admin.css")));
app.get("/admin.js", (req,res)=>res.sendFile(path.join(ROOT,"admin.js")));

app.use(express.static(path.join(ROOT,"public")));
app.get("/admin",(req,res)=>res.sendFile(path.join(ROOT,"admin.html")));
app.use((err,req,res,next)=>{
 const status=err instanceof multer.MulterError?(err.code==="LIMIT_FILE_SIZE"?413:400):err.status||err.statusCode||500;
 console.error(err);
 res.status(status).json({error:err.message||"Request failed."});
});

async function start() {
  if (supabase) await initializeSupabase();
  app.listen(PORT,()=>console.log(`Lord Qaliba site running at http://localhost:${PORT}`));
}
start().catch(error=>{
  console.error("Could not start Lord Qaliba website:",error);
  process.exitCode=1;
});
