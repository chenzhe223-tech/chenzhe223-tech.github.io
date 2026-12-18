#!/usr/bin/env python3
"""Local package gate and draft request preparation; no network or publishing."""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path, PurePosixPath
from html.parser import HTMLParser
from html import unescape, escape
from urllib.parse import urlparse
from PIL import Image

SCHEMA = 'inkora.publishguard/v1'
COVER = 'images/00_封面.jpg'
# Trusted originals from DAVYLAB BRAND-CURRENT.json and AB-ORIGINALS.json.
# Never trust an article's own hashes as the authority for its masthead.
BRAND_PINS = {
    'A': ('3.0', '5aad3b6182c101e1f73a1b94f4c9f07378d2b5ccd88c82675b78cd023c7ec6a7', (2048,302)),
    'B': ('4.1', '8723587f5e942d45ff3e3df7d41b5d8c812fd5d30506ef63adec78be6d10ba79', (2048,512)),
}
HTML = '05_公众号内联同步版.html'
PAYLOAD = '_sync_payload.json'
VOID = {'area','br','col','hr','img','input','meta','wbr'}
URL_ATTRS = {'src','href','xlink:href'}
TAGS = set('section div p span h1 h2 h3 h4 h5 h6 strong b em i u s del sup sub br hr img a blockquote ul ol li table thead tbody tr th td caption figure figcaption svg g rect path circle ellipse line polyline polygon text tspan defs clippath mask image foreignobject animatetransform animate set'.split())
URL_RE = re.compile(r'url\(\s*([\'\"]?)([^\s\'\"()]+)\1\s*\)', re.I)
HEX = re.compile(r'#[0-9a-fA-F]{6}$')
SHA = re.compile(r'[a-f0-9]{64}$')

class GuardError(Exception): pass

def need(ok, message):
    if not ok: raise GuardError(message)

def read_json(path):
    with path.open(encoding='utf-8') as f: return json.load(f)

def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()

def local(root, name):
    need(isinstance(name,str) and '\\' not in name and ':' not in name and not name.startswith('/') and '?' not in name and '#' not in name, '非法路径: '+str(name))
    p=PurePosixPath(name)
    need(str(p)==name and '..' not in p.parts and name not in ('','.','..'), '非规范路径: '+name)
    dest=(root/name).resolve()
    need(dest.is_relative_to(root.resolve()) and dest.is_file(), '缺少本地文件: '+name)
    return dest

def css(s):
    # Do not split semicolons within CSS URL/function arguments or quoted text.
    parts=re.split(r';(?=(?:[^()]*\([^()]*\))*[^()]*$)(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)(?=(?:[^\']*\'[^\']*\')*[^\']*$)', s or '')
    result={}
    for p in parts:
        if not p.strip(): continue
        k, sep, v=p.partition(':'); k=k.strip().lower();v=v.strip()
        need(sep and re.fullmatch(r'[a-z-]+',k) and k not in result and v, '重复或无效的内联CSS: '+p[:100])
        need(not re.search(r'javascript\s*:|expression\s*\(|@import|!important|behavior\s*:|\\',v,re.I), '不安全或不确定CSS: '+k)
        result[k]=v
    return result

def length(v):
    if v in ('0','0px'): return 0.0
    if re.fullmatch(r'\d+(?:\.\d+)?px',v or ''): return float(v[:-2])
    raise GuardError('水平间距必须用非负 px 或 0: '+str(v))

def lr(s,k):
    vals=s.get(k,'0').split()
    need(1<=len(vals)<=4,'无效间距 '+k)
    if len(vals)==1: a=b=vals[0]
    elif len(vals)==2: a=b=vals[1]
    elif len(vals)==3: a=b=vals[1]
    else: b,a=vals[1],vals[3]
    return length(s.get(k+'-left',a)),length(s.get(k+'-right',b))

class Node:
    def __init__(self,tag,attrs=None): self.tag=tag;self.attrs=attrs or {};self.children=[]
    @property
    def styles(self): return css(self.attrs.get('style',''))

class Parser(HTMLParser):
    def __init__(self,html):
        super().__init__(convert_charrefs=True);self.doc=Node('document');self.stack=[self.doc];self.refs=[];self.feed(html);self.close();need(len(self.stack)==1,'HTML标签未闭合')
    def add(self,t,a,closed=False):
        need(t in TAGS,'不允许的元素: '+t)
        attrs={}
        for k,v in a:
            need(k not in attrs and v is not None,'重复或空属性: '+k)
            need(not k.startswith('on') and k not in {'class','srcset','contenteditable','formaction'},'禁止属性: '+k)
            attrs[k]=v
            if k in URL_ATTRS:
                if k=='href' and t=='a':
                    u=urlparse(v);need(u.scheme in ('http','https') and u.netloc and not u.username and not u.password,'正文链接不安全')
                elif v.startswith('#') and t!='img' and t!='image': pass
                else: self.refs.append(v)
            if k=='style':
                d=css(v)
                for x in d.values():
                    found=URL_RE.findall(x)
                    need(not re.search(r'url\s*\(',URL_RE.sub('',x),re.I),'不支持的CSS URL')
                    for _,u in found:
                        if not u.startswith('#'): self.refs.append(u)
        n=Node(t,attrs);self.stack[-1].children.append(n)
        if t not in VOID and not closed:self.stack.append(n)
    def handle_starttag(self,t,a): self.add(t,a)
    def handle_startendtag(self,t,a): self.add(t,a,True)
    def handle_endtag(self,t):
        need(len(self.stack)>1 and self.stack[-1].tag==t,'HTML闭合顺序错误: '+t);self.stack.pop()
    def handle_data(self,d):self.stack[-1].children.append(d)
    def handle_decl(self,d):raise GuardError('正文必须为纯 HTML 片段')
    def handle_pi(self,d):raise GuardError('不允许处理指令')

def children(n):return [x for x in n.children if isinstance(x,Node)]
def visible_text(n):return n.tag!='svg' and any(x.strip() if isinstance(x,str) else visible_text(x) for x in n.children)
def walk(n):
    yield n
    for c in children(n):yield from walk(c)

def layout_check(parser,paper,pad,assets,masthead,check_unused=True):
    roots=children(parser.doc);need(len(roots)==1 and roots[0].tag=='section' and not any(isinstance(x,str) and x.strip() for x in parser.doc.children),'必须仅一个根 section')
    r=roots[0];s=r.styles
    for k,v in {'width':'100%','max-width':'100%','box-sizing':'border-box'}.items():need(s.get(k)==v,'根容器必须 '+k+':'+v)
    need(s.get('margin') in ('0','0px') and s.get('padding') in ('0','0px') and lr(s,'margin')==(0,0) and lr(s,'padding')==(0,0),'根容器必须显式 margin:0;padding:0')
    need(s.get('background-color','').lower()==paper.lower() and 'background' not in s,'根纸面背景丢失或被覆盖')
    cs=children(r);need(cs and cs[0].tag=='img' and cs[0].attrs.get('src')==masthead,'刊头必须是根容器首张独立图')
    need(parser.refs.count(masthead)==1,'固定刊头必须恰好出现一次')
    need(COVER not in parser.refs,'消息封面不可作为正文图片引用')
    for a in parser.refs:need(a in assets,'未登记或非本地素材: '+a)
    need(not any(isinstance(x,str) and x.strip() for x in r.children),'根容器文字必须位于直接子文字section')
    for n in cs:
        if visible_text(n) and n.tag!='svg':
            need(n.tag=='section','普通文字必须置于直接子section')
            need(n.styles.get('background-color','').lower()==paper.lower() and 'background' not in n.styles,'文字section必须显式继承纸面底色')
            need(lr(n.styles,'padding')==(pad,pad),'文字section应固定单层水平内边距')
        else:need(lr(n.styles,'padding')==(0,0),'满版视觉不能添加水平内边距')
    def inspect(n,depth=0,inside_svg=False):
        st=n.styles;inside_svg=inside_svg or n.tag=='svg'
        if not inside_svg:
            need(lr(st,'margin')==(0,0),'禁止额外水平 margin: '+n.tag)
            need(not any(k in st for k in ('padding-inline','padding-inline-start','padding-inline-end','margin-inline','margin-inline-start','margin-inline-end','inset','left','right','min-width','float','position','transform','translate')),'禁止额外布局偏移: '+n.tag)
            if depth>=2:need(lr(st,'padding')==(0,0),'检测到二次水平 padding: '+n.tag)
            if 'max-width' in st:need(st['max-width']=='100%','禁止像素限宽')
            if 'width' in st:need(st['width']=='100%' or n.tag=='img' and re.fullmatch(r'\d+(?:\.\d+)?%',st['width']) and 0<float(st['width'][:-1])<=100,'禁止宽度越界/限宽')
        if n.tag=='img':
            need(n.attrs.get('src') in assets,'图片 src 缺失或未知')
            if depth==1:need(st.get('width')=='100%' and st.get('height')=='auto' and st.get('display')=='block','满版图片必须100%/auto/block')
        for c in children(n):inspect(c,depth+1,inside_svg)
    inspect(r)
    if check_unused:
        for path,a in assets.items():
            if a['role']!='message_cover':need(path in parser.refs,'声明的正文素材未使用: '+path)

def package(root, static=False):
    root=root.resolve();m=read_json(local(root,'publish_manifest.json'))
    plan=m.get('brandPlan')
    need(plan in ('A','B'),'请声明当前 brandPlan A/B')
    version,brand_hash,brand_size=BRAND_PINS[plan]
    need(m.get('brandVersion')==version,'品牌版本不在本地受信任清单中，请核对现行规范')
    masthead='images/brand/'+plan+'-masthead.png'
    for name in ('01_公众号完整成稿.md','02_公众号排版预览.html','03_使用说明.txt','04_事实核查与来源.md'):
        need(local(root,name).stat().st_size>0,'交付文件为空: '+name)
    need(m.get('schema')==SCHEMA and m.get('publishMode')=='draft_only' and isinstance(m.get('articleId'),str) and m['articleId'].strip(),'清单 schema / articleId / draft_only 错误')
    need(m.get('htmlSource')==HTML and m.get('payload')==PAYLOAD and m.get('cover')==COVER and m.get('masthead')==masthead,'清单角色绑定不符')
    lay=m.get('layout',{});paper=lay.get('paper','');pad=lay.get('horizontalPaddingPx')
    need(isinstance(paper,str) and HEX.fullmatch(paper) and type(pad) is int and 12<=pad<=16,'纸面或内边距必须合法')
    assets={};hashes=set();roles={'message_cover','masthead_brand','hero_inline','body_image','motion_frame'}
    need(isinstance(m.get('assets'),list),'assets 必须为数组')
    for a in m['assets']:
        p=a['path'];role=a['role'];need(p.startswith('images/') and p not in assets and role in roles,'素材路径或角色异常: '+p)
        f=local(root,p);h=sha(f);need(h==a.get('sha256') and SHA.fullmatch(h) and h not in hashes,'哈希不符或素材重复: '+p);hashes.add(h)
        with Image.open(f) as im:
            im.verify()
        with Image.open(f) as im:
            im.load();need(list(im.size)==[a.get('width'),a.get('height')],'真实尺寸不符: '+p)
            if role=='message_cover':need(p==COVER and im.format=='JPEG' and im.size==(900,383),'消息封面角色/格式/尺寸错误')
            if role=='masthead_brand':need(p==masthead and h==brand_hash and im.format=='PNG' and im.size==brand_size,'固定刊头资产错误')
        assets[p]=a
    need(assets.get(COVER,{}).get('role')=='message_cover' and assets.get(masthead,{}).get('role')=='masthead_brand','缺少固定角色')
    need(sum(a['role']=='message_cover' for a in assets.values())==1 and sum(a['role']=='masthead_brand' for a in assets.values())==1,'封面或刊头角色不唯一')
    for i in range(1,4):need(assets.get(f'images/{i:02d}_正文配图.jpg',{}).get('role') in {'hero_inline','body_image'},'缺少真实正文图 '+str(i))
    main=local(root,HTML).read_text(encoding='utf-8');p=read_json(local(root,PAYLOAD))
    need(p.get('schema')=='inkora.wechat.handoff/v1' and p.get('action')=='prepare_wechat_draft_only' and p.get('approvalStatus')=='draft' and p.get('requiresAuthorApproval') is True and p.get('wechatDraftVerified') is False and p.get('published') is False,'交接状态错误')
    need(p.get('contentHtml')==main and p.get('publishManifest')=='publish_manifest.json','05 与 payload 不一致或清单未绑定')
    need(isinstance(p.get('title'),str) and p['title'].strip() and isinstance(p.get('author'),str) and p['author'].strip(),'标题/作者缺失')
    layout_check(Parser(main),paper,pad,assets,masthead)
    has_motion=any(a['role']=='motion_frame' for a in assets.values())
    if has_motion:
        for i in range(1,4):need(assets.get(f'images/motion/cover_{i:02d}.jpg',{}).get('role')=='motion_frame','动态内封帧缺失')
        sf=local(root,'06_公众号静态备用版.html').read_text(encoding='utf-8');layout_check(Parser(sf),paper,pad,assets,masthead,False)
        def readable(n):return '' if n.tag=='svg' else ''.join(x if isinstance(x,str) else readable(x) for x in n.children)
        need(re.sub(r'\s+','',readable(Parser(main).doc))==re.sub(r'\s+','',readable(Parser(sf).doc)),'动态与静态普通正文不一致')
        need(not re.search(r'<(?:animate|animatetransform|set)\b',sf,re.I),'静态备用版仍包含动态元素')
        local(root,'07_动态装帧配置.json')
    if static:
        need(has_motion,'没有声明静态备用版');main=sf
    return m,p,assets,main

def cdn(u):
    if not isinstance(u,str) or 'REPLACE_WITH' in u:return False
    p=urlparse(u);return p.scheme=='https' and p.hostname in {'mmbiz.qpic.cn','mmbiz.qlogo.cn'} and bool(p.path.strip('/')) and not p.username and not p.password and p.port in (None,443)

def mapping(m,assets,receipt):
    need(receipt.get('schema')=='inkora.publishguard.upload/v1' and receipt.get('articleId')==m['articleId'],'上传回执身份不符')
    out={};media=None;used_urls=set();seen=set()
    for x in receipt.get('assets',[]):
        path=x.get('path');a=assets.get(path)
        need(a and path not in seen and x.get('role')==a['role'] and x.get('sha256')==a['sha256'],'回执角色/哈希不符: '+str(path));seen.add(path)
        if path==COVER:
            media=x.get('mediaId');need(isinstance(media,str) and media.strip() and 'REPLACE_WITH' not in media and not x.get('url'),'封面回执必须为真实 media_id')
        else:
            u=x.get('url');need(cdn(u) and not x.get('mediaId') and u not in used_urls,'正文回执必须为独立微信素材URL: '+path);out[path]=u;used_urls.add(u)
    need(seen==set(assets) and media,'回执缺失素材')
    return media,out

# Replace URL attribute values and CSS url(...) tokens, not any prose or other styles.
ATTR_RE=re.compile(r'(\b(?:src|href|xlink:href|style)\s*=\s*)([\'\"])(.*?)\2',re.I|re.S)
TAG_RE=re.compile(r'<(?:[^<>\'\"]|\'[^\']*\'|\"[^\"]*\")+>',re.S)
def replace_refs(html,mapping):
    def sub(m):
        prefix,q,val=m.groups();k=prefix.split('=')[0].strip().lower()
        if k=='style':
            def csssub(u):
                quote,path=u.groups();return 'url('+quote+escape(mapping.get(unescape(path),unescape(path)),quote=True)+quote+')' if unescape(path) in mapping else u.group(0)
            val=URL_RE.sub(csssub,val)
        elif unescape(val) in mapping:val=escape(mapping[unescape(val)],quote=True)
        return prefix+q+val+q
    return TAG_RE.sub(lambda m: m.group(0) if re.match(r'<a(?:\s|>)',m.group(0),re.I) else ATTR_RE.sub(sub,m.group(0)),html)

def canonical(node):
    attrs=dict(node.attrs)
    if 'style' in attrs:attrs['style']={k:re.sub(r'\s+',' ',v.strip()) for k,v in css(attrs['style']).items()}
    ch=[]
    for x in node.children:
        if isinstance(x,Node):ch.append(canonical(x))
        elif x.strip():ch.append(re.sub(r'\s+',' ',x))
    return [node.tag,attrs,ch]

def prepare(root,receipt,approval_ref,output,static=False):
    need(isinstance(approval_ref,str) and approval_ref.strip(),'缺少作者批准记录标识')
    m,p,a,h=package(root,static);media,urls=mapping(m,a,receipt)
    transformed=replace_refs(h,urls);orig=Parser(h);after=Parser(transformed)
    need(after.refs==[urls[k] for k in orig.refs],'图片引用映射不完整')
    # Verify all non-image content unchanged by reversing the unique URL mapping.
    need(canonical(Parser(replace_refs(transformed,{v:k for k,v in urls.items()})).doc)==canonical(orig.doc),'非图片内容或样式发生变化')
    output.mkdir(parents=True,exist_ok=True)
    req={'articles':[{'title':p['title'],'author':p['author'],'content':transformed,'thumb_media_id':media,**({'digest':p['digest']} if isinstance(p.get('digest'),str) else {})}]}
    write_json(output/'draft_request.json',req)
    write_json(output/'prepare_state.json',{'schema':'inkora.publishguard.prepare/v1','articleId':m['articleId'],'approvalRef':approval_ref,'staticFallback':static,'requestSha256':sha(output/'draft_request.json'),'status':'REQUEST_READY','published':False})
    return req

def verify(output,readback,expected_draft_id):
    state=read_json(output/'prepare_state.json');need(state.get('status')=='REQUEST_READY' and state.get('requestSha256')==sha(output/'draft_request.json'),'准备请求缺失或被修改')
    req=read_json(output/'draft_request.json')['articles'][0]
    need(isinstance(expected_draft_id,str) and expected_draft_id.strip() and readback.get('draftId')==expected_draft_id,'草稿ID与真实上传响应不符')
    need(readback.get('thumbMediaId')==req['thumb_media_id'],'草稿封面 media_id 不符')
    need(isinstance(readback.get('contentHtml'),str) and canonical(Parser(readback['contentHtml']).doc)==canonical(Parser(req['content']).doc),'草稿正文结构、文本、样式或素材与请求不符')
    return {'status':'READBACK_PASS','draftId':readback['draftId'],'clientVisualVerified':False,'published':False,'note':'仅比对所提供回读，必须核对真实接口来源和微信手机预览'}

def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='cmd',required=True)
    c=sub.add_parser('check');c.add_argument('root',type=Path)
    c=sub.add_parser('prepare');c.add_argument('root',type=Path);c.add_argument('--receipt',type=Path,required=True);c.add_argument('--approval-ref',required=True);c.add_argument('--output',type=Path,required=True);c.add_argument('--static-approved',action='store_true',help='仅在作者明确同意静态备用版后使用')
    c=sub.add_parser('verify');c.add_argument('output',type=Path);c.add_argument('--readback',type=Path,required=True);c.add_argument('--expected-draft-id',required=True,help='实际草稿上传接口返回的ID')
    args=p.parse_args()
    try:
        if args.cmd=='check':m,_,a,_=package(args.root);result={'status':'PACKAGE_PASS','articleId':m['articleId'],'assets':len(a),'uploaded':False}
        elif args.cmd=='prepare':prepare(args.root,read_json(args.receipt),args.approval_ref,args.output,args.static_approved);result={'status':'REQUEST_READY','uploaded':False,'published':False}
        else:result=verify(args.output,read_json(args.readback),args.expected_draft_id)
        print(json.dumps(result,ensure_ascii=False));return 0
    except (GuardError,ValueError,KeyError,TypeError,OSError,AttributeError) as e:
        print(json.dumps({'status':'INCOMPLETE' if args.cmd=='verify' else 'BLOCKED','reason':str(e),'published':False},ensure_ascii=False),file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
