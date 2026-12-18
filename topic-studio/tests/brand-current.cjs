const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const brand=require('../brand-current.js'),api=require('../ai-production-prompt.js');
const load=f=>fs.readFileSync(path.resolve(__dirname,'..',f));
for(const [column,plan] of [['DAVYLAB 的 AI 实验室','A'],['AI自研产品集','A'],['DAVYLAB财经快讯','B'],['认识大师系列','B'],['跟着DAVY看世界','B'],['AI前沿资讯','A']]){
 const t={column,title:'AI 时代的旅行',format:'文章'},b=brand.resolve(t);
 assert.equal(b.plan,plan);
 assert.equal(brand.route({...t,brandPlan:'B'}),'B');
 for(const x of [b.masthead,b.light,b.dark]){
  const png=load(x.preview);
  assert.equal(crypto.createHash('sha256').update(png).digest('hex'),x.hash);
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],x.size)
 }
 for(const v of b.video){
  const clip=load(v.mirror);
  assert.equal(clip.length,v.bytes);
  assert.equal(crypto.createHash('sha1').update('blob '+clip.length+'\0').update(clip).digest('hex'),v.git_blob_sha1)
 }
 for(const mode of ['production','planning','finance']){
  const {text,manifest}=api.build(t,{mode});
  assert.ok(text.includes(b.light.hash)&&text.includes(b.dark.hash)&&!text.includes('masthead-v1'));
  if(mode==='production'){
   assert.ok(text.includes(b.masthead.hash)&&text.includes(b.masthead.path));
   assert.equal(manifest.filter(x=>x.endsWith(b.masthead.path)).length,1)
  }
 }
}
console.log('PASS: routes, overrides, PNG dimensions/SHA-256, clip hashes and production prompts');
