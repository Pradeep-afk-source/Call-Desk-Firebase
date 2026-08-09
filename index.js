const {onCall} = require("firebase-functions/v2/https");
const {onObjectFinalized} = require("firebase-functions/v2/storage");
const {initializeApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {getStorage} = require("firebase-admin/storage");
const XLSX = require("xlsx");

initializeApp();
const db = getFirestore();
const ADMIN_EMAIL = "onelook@mail.com";

function assertAdmin(request) {
  if (!request.auth || request.auth.token.email !== ADMIN_EMAIL) throw new Error("Admin only");
}

exports.createUserAccount = onCall({region:"asia-south1"}, async request => {
  assertAdmin(request);
  const {email,password,name} = request.data || {};
  if(!email || !password || password.length < 6) throw new Error("Valid email and password (6+ chars) required");
  const user = await getAuth().createUser({email,password,displayName:name || email});
  await db.collection("users").doc(user.uid).set({
    uid:user.uid,email,name:name||email,role:"user",active:true,createdAt:FieldValue.serverTimestamp()
  });
  return {uid:user.uid};
});

exports.importDatabaseFile = onObjectFinalized({region:"asia-south1",timeoutSeconds:540,memory:"1GiB"}, async event => {
  const object=event.data;
  const path=object.name || "";
  if(!path.startsWith("imports/")) return;
  const bucket=getStorage().bucket(object.bucket);
  const [buf]=await bucket.file(path).download();
  const ext=path.toLowerCase().split(".").pop();
  let rows=[];
  if(ext==="csv") {
    const wb=XLSX.read(buf.toString("utf8"),{type:"string"});
    rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});
  } else {
    const wb=XLSX.read(buf,{type:"buffer"});
    rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});
  }
  const headers=rows.length?Object.keys(rows[0]):[];
  const find=(keys)=>{const h=headers.find(x=>keys.some(k=>String(x).toLowerCase().replace(/[ _-]/g,"").includes(k)));return h||""};
  const nameH=find(["name","customer","client","lead","fullname"]);
  const mobileH=find(["mobile","phone","contact","number","cell"]);
  const altH=find(["alt","alternate","second","secondary"]);
  const addressH=find(["address","location","city","area"]);
  const statusH=find(["status","state","result"]);
  const remarksH=find(["remark","remarks","note","comment"]);
  const assignedH=find(["assignedto","assignee","user","agent","owner"]);
  let batch=db.batch(), n=0, batchCount=0;
  const flush=async()=>{if(batchCount){await batch.commit();batch=db.batch();batchCount=0}};
  for(const row of rows){
    const name=String(row[nameH]||row.Name||"").trim();
    const mobile=String(row[mobileH]||row.Mobile||row.phone||"").trim();
    if(!name && !mobile) continue;
    let assignedTo=String(row[assignedH]||"").trim();
    const ref=db.collection("records").doc();
    batch.set(ref,{name,mobile,alt:String(row[altH]||"").trim(),address:String(row[addressH]||"").trim(),
      status:String(row[statusH]||"Pending").trim()||"Pending",remarks:String(row[remarksH]||"").trim(),
      assignedTo:assignedTo||"",sourceFile:path,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
    n++;batchCount++; if(batchCount>=450){await flush()}
  }
  await flush();
  await db.collection("imports").doc().set({sourceFile:path,rowsImported:n,processedAt:FieldValue.serverTimestamp(),status:"complete"});
  return null;
});

exports.trackVisitor = onCall({region:"asia-south1"}, async request => {
  if (!request.auth) throw new Error("Login required");
  const crypto = require("crypto");
  const ip = request.rawRequest?.ip || request.rawRequest?.headers?.["x-forwarded-for"] || "unknown";
  const ipHash = crypto.createHash("sha256").update(String(ip)).digest("hex").slice(0,32);
  const uid = request.auth.uid;
  const day = new Date().toISOString().slice(0,10);
  const ref = db.collection("visitorStats").doc(ipHash);
  await ref.set({lastSeen:FieldValue.serverTimestamp(),hits:FieldValue.increment(1),lastPath:String(request.data?.path||"/"),lastUid:uid,lastDay:day},{merge:true});
  const daily = db.collection("analytics").doc(uid);
  await daily.set({uid,lastSeen:FieldValue.serverTimestamp(),lastPath:String(request.data?.path||"/"),hits:FieldValue.increment(1)},{merge:true});
  return {ok:true};
});

exports.getVisitorAnalytics = onCall({region:"asia-south1"}, async request => {
  if (!request.auth || request.auth.token.email !== ADMIN_EMAIL) throw new Error("Admin only");
  const snap=await db.collection("visitorStats").get();
  let hits=0; snap.forEach(d=>{hits += Number(d.data().hits||0)});
  const now=Date.now();
  const activeSnap=await db.collection("analytics").get();
  let active=0, visitors=0;
  activeSnap.forEach(d=>{visitors++; const t=d.data().lastSeen?.toMillis?.(); if(t && now-t<5*60*1000) active++;});
  return {uniqueIPs:snap.size,totalHits:hits,visitors,active};
});
