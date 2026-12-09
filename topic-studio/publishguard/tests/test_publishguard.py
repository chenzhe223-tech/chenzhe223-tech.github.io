"""Synthetic fixture tests only. No real WeChat uploads, no real article approval."""
import tempfile, shutil, sys, json, unittest, os
from pathlib import Path
from PIL import Image, ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import publishguard as pg
BASE=Path(__file__).resolve().parents[1]
BRAND=Path(os.environ.get('PUBLISHGUARD_TEST_BRAND',str(BASE/'assets/davylab-editorial-masthead-v1.png' if (BASE/'assets/davylab-editorial-masthead-v1.png').is_file() else BASE.parent/'brand/davylab-editorial-masthead-v1.png')))
class TestGuard(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name)/'package';self.r.mkdir();self.out=Path(self.tmp.name)/'output';self.assets=[]
  for name in ('01_公众号完整成稿.md','02_公众号排版预览.html','03_使用说明.txt','04_事实核查与来源.md'):(self.r/name).write_text('合成测试文件',encoding='utf-8')
  for i,(p,role,sz) in enumerate([(pg.COVER,'message_cover',(900,383)),(pg.MASTHEAD,'masthead_brand',(2048,302)),('images/01_正文配图.jpg','hero_inline',(1080,720)),('images/02_正文配图.jpg','body_image',(1080,720)),('images/03_正文配图.jpg','body_image',(1080,720))]):
   f=self.r/p;f.parent.mkdir(parents=True,exist_ok=True)
   if p==pg.MASTHEAD:shutil.copyfile(BRAND,f)
   else:
    im=Image.new('RGB',sz,(30+i*30,80,120));ImageDraw.Draw(im).rectangle((20,20,200+i*20,200),fill='white');im.save(f,'JPEG')
   self.assets.append(dict(path=p,role=role,width=sz[0],height=sz[1],sha256=pg.sha(f)))
  self.m={'schema':pg.SCHEMA,'articleId':'qa-only','publishMode':'draft_only','htmlSource':pg.HTML,'payload':pg.PAYLOAD,'cover':pg.COVER,'masthead':pg.MASTHEAD,'layout':{'paper':'#F1F3F5','horizontalPaddingPx':14},'assets':self.assets}
  self.img=lambda p:f'<img src="{p}" style="width:100%;height:auto;display:block;" />'
  self.h='<section style="width:100%;max-width:100%;margin:0;padding:0;box-sizing:border-box;background-color:#F1F3F5;">'+self.img(pg.MASTHEAD)+self.img(self.assets[2]['path'])+'<section style="padding:12px 14px;background-color:#F1F3F5;"><p style="background-color:#E5EAF0;margin:0;">QA 文字与底色</p><p>示例文字</p>'+self.img(self.assets[3]['path'])+self.img(self.assets[4]['path'])+'</section></section>'
  self.p={'schema':'inkora.wechat.handoff/v1','product':'INKORA','brand':'DAVYLAB','title':'合成测试稿','author':'DAVYLAB','action':'prepare_wechat_draft_only','approvalStatus':'draft','requiresAuthorApproval':True,'wechatDraftVerified':False,'published':False,'publishManifest':'publish_manifest.json'}
  self.receipt={'schema':'inkora.publishguard.upload/v1','articleId':'qa-only','assets':[{**{k:a[k] for k in ('path','role','sha256')},**({'mediaId':'synthetic-test-media-id'} if a['role']=='message_cover' else {'url':f'https://mmbiz.qpic.cn/synthetic-fixture/{i}'})} for i,a in enumerate(self.assets)]}
  self.save()
 def tearDown(self):self.tmp.cleanup()
 def save(self):pg.write_json(self.r/'publish_manifest.json',self.m);(self.r/pg.HTML).write_text(self.h,encoding='utf-8');self.p['contentHtml']=self.h;pg.write_json(self.r/pg.PAYLOAD,self.p)
 def reject(self):self.save();self.assertRaises(pg.GuardError,pg.package,self.r)
 def prep(self):return pg.prepare(self.r,self.receipt,'synthetic-approval-fixture',self.out)['articles'][0]
 def test_valid(self):self.assertEqual(len(pg.package(self.r)[2]),5)
 def test_wrong_cover(self):self.m['cover']=pg.MASTHEAD;self.reject()
 def test_cover_role(self):self.assets[0]['role']='hero_inline';self.reject()
 def test_cover_in_body(self):self.h=self.h.replace(self.assets[2]['path'],pg.COVER);self.reject()
 def test_masthead_wrong_position(self):self.h=self.h.replace(self.img(pg.MASTHEAD)+self.img(self.assets[2]['path']),self.img(self.assets[2]['path'])+self.img(pg.MASTHEAD));self.reject()
 def test_masthead_repeated(self):self.h=self.h.replace('</p>',self.img(pg.MASTHEAD)+'</p>',1);self.reject()
 def test_hash(self):self.assets[2]['sha256']='0'*64;self.reject()
 def test_dimensions(self):self.assets[2]['width']=123;self.reject()
 def test_missing_file(self):(self.r/self.assets[2]['path']).unlink();self.reject()
 def test_root_bg(self):self.h=self.h.replace('background-color:#F1F3F5;','',1);self.reject()
 def test_section_bg(self):self.h=self.h.replace('padding:12px 14px;background-color:#F1F3F5;','padding:12px 14px;');self.reject()
 def test_root_margin(self):self.h=self.h.replace('margin:0;padding:0','margin:10px;padding:0',1);self.reject()
 def test_padding(self):self.h=self.h.replace('padding:12px 14px','padding:12px 20px');self.reject()
 def test_nested_padding(self):self.h=self.h.replace('background-color:#E5EAF0;margin:0;','background-color:#E5EAF0;margin:0;padding:0 12px;');self.reject()
 def test_script(self):self.h=self.h.replace('</p>','<script>alert(1)</script></p>',1);self.reject()
 def test_css_class(self):self.h=self.h.replace('<p>','<p class="x">',1);self.reject()
 def test_external_image(self):self.h=self.h.replace(self.assets[2]['path'],'https://example.test/hero');self.reject()
 def test_payload_mismatch(self):self.p['contentHtml']='bad';pg.write_json(self.r/pg.PAYLOAD,self.p);self.assertRaises(pg.GuardError,pg.package,self.r)
 def test_published_flag(self):self.p['published']=True;self.reject()
 def test_approval(self):self.assertRaises(pg.GuardError,pg.prepare,self.r,self.receipt,'',self.out)
 def test_wrong_receipt_role(self):self.receipt['assets'][0]['role']='masthead_brand';self.assertRaises(pg.GuardError,self.prep)
 def test_receipt_wrong_cdn(self):self.receipt['assets'][1]['url']='https://example.test/foo';self.assertRaises(pg.GuardError,self.prep)
 def test_receipt_duplicate_url(self):self.receipt['assets'][2]['url']=self.receipt['assets'][1]['url'];self.assertRaises(pg.GuardError,self.prep)
 def test_prepare(self):r=self.prep();self.assertEqual(r['thumb_media_id'],'synthetic-test-media-id');self.assertIn('background-color:#F1F3F5',r['content']);self.assertNotIn(pg.MASTHEAD,r['content']);self.assertIn('QA 文字与底色',r['content'])
 def rb(self):r=self.prep();return {'draftId':'synthetic-draft-id','thumbMediaId':r['thumb_media_id'],'contentHtml':r['content']}
 def test_readback_ok(self):self.assertEqual(pg.verify(self.out,self.rb(),'synthetic-draft-id')['status'],'READBACK_PASS')
 def test_readback_cover(self):r=self.rb();r['thumbMediaId']='wrong';self.assertRaises(pg.GuardError,pg.verify,self.out,r,'synthetic-draft-id')
 def test_readback_bg(self):r=self.rb();r['contentHtml']=r['contentHtml'].replace('background-color:#F1F3F5;','',1);self.assertRaises(pg.GuardError,pg.verify,self.out,r,'synthetic-draft-id')
 def test_readback_text(self):r=self.rb();r['contentHtml']=r['contentHtml'].replace('QA 文字与底色','文本被改写');self.assertRaises(pg.GuardError,pg.verify,self.out,r,'synthetic-draft-id')
 def test_readback_inner_bg(self):r=self.rb();r['contentHtml']=r['contentHtml'].replace('background-color:#E5EAF0;','',1);self.assertRaises(pg.GuardError,pg.verify,self.out,r,'synthetic-draft-id')
 def test_readback_wrapper(self):r=self.rb();r['contentHtml']='<section>'+r['contentHtml']+'</section>';self.assertRaises(pg.GuardError,pg.verify,self.out,r,'synthetic-draft-id')
 def test_readback_wrong_id(self):r=self.rb();self.assertRaises(pg.GuardError,pg.verify,self.out,r,'different-draft-id')
 def dynamic(self):
  frames=[]
  for i in range(1,4):
   path=f'images/motion/cover_{i:02d}.jpg';f=self.r/path;f.parent.mkdir(parents=True,exist_ok=True);Image.new('RGB',(1080,460),(i*60,80,60)).save(f,'JPEG');a=dict(path=path,role='motion_frame',width=1080,height=460,sha256=pg.sha(f));self.assets.append(a);frames.append(path);self.receipt['assets'].append({**{k:a[k] for k in ('path','role','sha256')},'url':f'https://mmbiz.qpic.cn/synthetic-motion/{i}'})
  static=self.h.replace(self.img(self.assets[2]['path']),self.img(frames[0])+self.img(self.assets[2]['path']),1);(self.r/'06_公众号静态备用版.html').write_text(static,encoding='utf-8');pg.write_json(self.r/'07_动态装帧配置.json',{'schema':'inkora.motion-editorial.production/v1'})
  svg='<section style="width:100%;"><svg viewBox="0 0 1080 460"><g><animateTransform attributeName="transform" type="translate" values="0 0;0 -460;0 -920" dur="4.5s" calcMode="discrete" repeatCount="indefinite" begin="0s" end="click" fill="freeze"></animateTransform>'+''.join(f'<foreignObject x="0" y="{i*460}" width="1080" height="460"><svg style="background-image:url(\'{path}\');"></svg></foreignObject>' for i,path in enumerate(frames))+'</g></svg></section>'
  self.h=self.h.replace(self.img(self.assets[2]['path']),svg+self.img(self.assets[2]['path']),1);self.save()
 def test_dynamic_package(self):self.dynamic();self.assertEqual(len(pg.package(self.r)[2]),8);r=self.prep();self.assertIn('animateTransform',r['content']);self.assertIn('https://mmbiz.qpic.cn/synthetic-motion/3',r['content'])
 def test_dynamic_static_fallback(self):self.dynamic();r=pg.prepare(self.r,self.receipt,'synthetic-approval',self.out,True)['articles'][0];self.assertNotIn('animateTransform',r['content']);self.assertIn('https://mmbiz.qpic.cn/synthetic-motion/1',r['content'])
 def test_dynamic_fallback_text_mismatch(self):self.dynamic();f=self.r/'06_公众号静态备用版.html';f.write_text(f.read_text(encoding='utf-8').replace('示例文字','不一致'),encoding='utf-8');self.assertRaises(pg.GuardError,pg.package,self.r)
 def test_svg_mapping(self):
  h='<svg><image href="images/motion/cover_01.jpg"/><foreignObject><svg style="background-image:url(\'images/motion/cover_02.jpg\');"></svg></foreignObject></svg>'
  d={'images/motion/cover_01.jpg':'https://mmbiz.qpic.cn/a','images/motion/cover_02.jpg':'https://mmbiz.qpic.cn/b'}
  self.assertEqual(pg.Parser(pg.replace_refs(h,d)).refs,list(d.values()))
if __name__=='__main__':unittest.main(verbosity=2)
