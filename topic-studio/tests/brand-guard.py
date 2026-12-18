"""Offline tests for INKORA A/B masthead selection. No uploads."""
import json, tempfile, sys, shutil
from pathlib import Path
from PIL import Image
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/'publishguard/scripts'))
import publishguard as guard

def check(plan,case):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        (root/'images/brand').mkdir(parents=True)
        for name in ['01_公众号完整成稿.md','02_公众号排版预览.html','03_使用说明.txt','04_事实核查与来源.md']:
            (root/name).write_text('fixture',encoding='utf8')
        def save(path,obj):
            (root/path).write_text(json.dumps(obj),encoding='utf8')
        version,sha,size=guard.BRAND_PINS[plan]
        logo='images/brand/'+plan+'-masthead.png'
        if case=='cross':sha=guard.BRAND_PINS['A' if plan=='B' else 'B'][1]
        shutil.copyfile(BASE/'brand/current'/(sha+'.png'),root/logo)
        if case=='tamper':
            with (root/logo).open('ab') as stream:stream.write(b'changed')
        assets=[]
        def register(path,role):
            with Image.open(root/path) as im:
                assets.append(dict(path=path,role=role,width=im.width,height=im.height,sha256=guard.sha(root/path)))
        register(logo,'masthead_brand')
        def tag(path):return f'<img src="{path}" style="width:100%;height:auto;display:block">'
        html='<section style="width:100%;max-width:100%;margin:0;padding:0;box-sizing:border-box;background-color:#FFFFFF">'+tag(logo)
        if case=='duplicate':html+=tag(logo)
        for i in range(4):
            path=f'images/{i:02d}_正文配图.jpg' if i else guard.COVER
            Image.new('RGB',(900,383) if not i else (1080,600),(i*50,80,130)).save(root/path)
            register(path,'body_image' if i else 'message_cover')
            if i:html+=tag(path)
        html+='<section style="padding:0 14px;background-color:#FFFFFF">测试</section></section>'
        (root/guard.HTML).write_text(html,encoding='utf8')
        save(guard.PAYLOAD,dict(schema='inkora.wechat.handoff/v1',title='测试',author='DAVYLAB',approvalStatus='draft',published=False,requiresAuthorApproval=True,wechatDraftVerified=False,action='prepare_wechat_draft_only',contentHtml=html,publishManifest='publish_manifest.json'))
        save('publish_manifest.json',dict(schema=guard.SCHEMA,articleId='fixture',publishMode='draft_only',htmlSource=guard.HTML,payload=guard.PAYLOAD,cover=guard.COVER,masthead=logo,brandPlan=plan,brandVersion=version if case!='old' else '1.0',assets=assets,layout=dict(paper='#FFFFFF',horizontalPaddingPx=14)))
        try:guard.package(root)
        except guard.GuardError as e:
            if case=='ok': raise
            print(plan,case,'blocked',e)
        else:
            assert case=='ok',case
            print(plan,'pass')
for p in 'AB':
    for case in ['ok','old','cross','tamper','duplicate']:check(p,case)
