#!/usr/bin/env python3
"""WEBU social previews only. No article publication, body edits or paid API."""
import argparse, html, io, json, re, sys, time
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[2]
SITE = "https://www.webu.sk/"
DIR = "assets/journal/social-preview/"
REQUIRED = ("og:image", "og:image:secure_url", "og:image:width", "og:image:height",
            "og:image:type", "og:image:alt", "og:title", "og:description", "og:url",
            "og:type", "og:site_name", "twitter:card", "twitter:image", "twitter:title",
            "twitter:description")
PAIRS = {"blog-5-website-mistakes-en.html":"blog-5-chyb-na-webstranke.html",
         "blog-pricing-business-en.html":"blog-cena.html",
         "blog-customer-trust-en.html":"blog-dovera.html",
         "blog-luxury-en.html":"blog-luxus.html",
         "blog-website-roi-en.html":"blog-web.html",
         "blog-website-cost-en.html":"blog-kolko-stoji-webstranka.html",
         "blog-seo-websites-en.html":"blog-seo-webstranky.html"}
SOCIAL = re.compile(r'<meta\b[^>]*(?:name|property)\s*=\s*["\'](?:og:|twitter:)[^"\']*["\'][^>]*>', re.I)
PEXELS = re.compile(r'https://images\.pexels\.com/photos/(\d+)/[^?#]+(?:[?#].*)?$')
UA = "LinkedInBot/1.0"
class Parsed(HTMLParser):
    def __init__(self, raw):
        super().__init__(convert_charrefs=True)
        self.head=False; self.meta={}; self.images=[]; self.canonical=""; self.redirect=False
        self.feed(raw)
    def handle_starttag(self, tag, attrs):
        d=dict(attrs)
        if tag=="head": self.head=True
        if tag=="meta" and self.head:
            k=(d.get("property") or d.get("name") or "").lower()
            self.meta.setdefault(k,[]).append(d.get("content") or "")
            if (d.get("http-equiv") or "").lower()=="refresh": self.redirect=True
        if tag=="link" and self.head and (d.get("rel") or "").lower()=="canonical":
            self.canonical=d.get("href") or ""
        if tag=="img": self.images.append(d)
    def handle_endtag(self,tag):
        if tag=="head": self.head=False
    def first(self,k):
        return next(iter(self.meta.get(k,[])),"")
def title_of(raw):
    for tag in ("h1","title"):
        m=re.search(r'<'+tag+r'\b[^>]*>(.*?)</'+tag+r'>',raw,re.I|re.S)
        if m: return html.unescape(re.sub(r'<[^>]+>','',m[1])).strip()
    return ""
def group(name):
    return PAIRS.get(name,name[:-8]+".html" if name.endswith("-en.html") else name)
def jpeg_size(data):
    if data[:2]!=b'\xff\xd8': raise ValueError("not a JPEG")
    i=2
    while i<len(data):
        if data[i]!=255: raise ValueError("invalid JPEG marker")
        while i<len(data) and data[i]==255: i+=1
        marker=data[i]; i+=1
        if marker in (0xD8,0xD9,0x01) or 0xD0<=marker<=0xD7: continue
        n=int.from_bytes(data[i:i+2],"big")
        if n<2 or i+n>len(data): raise ValueError("invalid JPEG segment")
        if marker in (0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF):
            return int.from_bytes(data[i+5:i+7],"big"),int.from_bytes(data[i+3:i+5],"big")
        if marker==0xDA: break
        i+=n
    raise ValueError("JPEG has no dimensions")
def fetch(url, ua=UA, limit=8_000_000):
    with urlopen(Request(url,headers={"User-Agent":ua,"Cache-Control":"no-cache","Accept":"*/*"}),timeout=15) as response:
        data=response.read(limit+1)
        if response.status!=200 or len(data)>limit: raise ValueError("bad response: "+url)
        return data,response.headers.get_content_type(),response.geturl()
def local_path(src):
    u=urlsplit(urljoin(SITE,src or ""))
    if u.scheme!="https" or u.netloc!="www.webu.sk" or not u.path.startswith("/assets/journal/"): return None
    p=u.path.lstrip("/")
    if p.endswith(("-640.webp","-1280.webp")): p=re.sub(r'-(?:640|1280)\.webp$','-social.jpg',p)
    if ".." in Path(p).parts or not p.lower().endswith((".jpg",".jpeg")): return None
    return p
def valid(path,root=ROOT):
    if not path or not (root/path).is_file(): return False
    try:
        w,h=jpeg_size((root/path).read_bytes())
        return w>=600 and h>=315
    except (ValueError,OSError,IndexError): return False
def banner(root,name,subtitle):
    from PIL import Image,ImageDraw,ImageFont
    path=root/(DIR+name)
    if valid(DIR+name,root): return
    path.parent.mkdir(parents=True,exist_ok=True)
    im=Image.new("RGB",(1200,630),"#0c1930"); d=ImageDraw.Draw(im)
    d.rounded_rectangle((785,105,1115,490),radius=22,fill="#183553",outline="#426181",width=3)
    d.rounded_rectangle((810,135,1090,442),radius=12,fill="#f7f9fd")
    d.rectangle((810,135,1090,182),fill="#203c5a")
    for x in (826,844,862): d.ellipse((x,150,x+10,160),fill="#f4c766")
    d.rounded_rectangle((834,207,1066,286),radius=9,fill="#dbe5f0")
    for x in (834,916,998): d.rounded_rectangle((x,309,x+68,402),radius=8,fill="#c9d7e8")
    d.rounded_rectangle((750,475,1150,497),radius=9,fill="#426181")
    bold="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"; regular="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    font=lambda path,size: ImageFont.truetype(path,size)
    d.text((76,128),"WEBU",font=font(bold,112),fill="#f4c766")
    d.text((82,279),subtitle,font=font(bold,41),fill="white")
    d.text((84,365),"www.webu.sk",font=font(regular,34),fill="#dbe5f0")
    d.rectangle((83,440,260,446),fill="#f4c766")
    im.save(path,"JPEG",quality=88,optimize=True)
def candidate(src,root=ROOT,download=False):
    p=local_path(src)
    if valid(p,root): return p
    m=PEXELS.fullmatch(src or "")
    if not m: return None
    p=DIR+"pexels-"+m[1]+".jpg"
    if valid(p,root): return p
    if not download: return None
    from PIL import Image,ImageOps
    # Pexels explicitly permits free download, adaptation and web/social use.
    # Copy only the exact existing editorial photograph, never search for a replacement.
    url=f"https://images.pexels.com/photos/{m[1]}/pexels-photo-{m[1]}.jpeg?auto=compress&cs=tinysrgb&w=1600"
    try:
        data,ctype,final=fetch(url,"WEBU editorial image maintenance")
        if urlsplit(final).hostname!="images.pexels.com" or not ctype.startswith("image/"): raise ValueError("unexpected source")
        im=ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        if im.width<600 or im.height<315: raise ValueError("source too small")
        out=root/p; out.parent.mkdir(parents=True,exist_ok=True)
        ImageOps.fit(im,(1200,630),method=Image.Resampling.LANCZOS).save(out,"JPEG",quality=86,optimize=True)
        return p
    except Exception as exc:
        print("IMAGE DOWNLOAD FAILED",m[1],str(exc),flush=True)
        return None
def fallback(root,home=False):
    paths=[DIR+("webu-home.jpg" if home else "webu-journal.jpg"),"assets/journal/website-review-social.jpg"]
    for p in paths:
        if valid(p,root): return p
    raise ValueError("missing fallback image")
def rewrite(raw,title,desc,url,article=True,image=None,image_alt="",root=ROOT,download=False):
    old=Parsed(raw)
    p=candidate(image,root,download) or candidate(old.first("og:image"),root,False)
    if not p:
        p=fallback(root,not article)
        image_alt="WEBU Journal" if article else "WEBU"
    w,h=jpeg_size((root/p).read_bytes()); src=SITE+p
    values={"og:type":"article" if article else "website","og:site_name":"WEBU",
            "og:title":title,"og:description":desc or title,"og:url":url,
            "og:image":src,"og:image:secure_url":src,"og:image:width":str(w),"og:image:height":str(h),
            "og:image:type":"image/jpeg","og:image:alt":image_alt or title,
            "twitter:card":"summary_large_image","twitter:title":title,
            "twitter:description":desc or title,"twitter:image":src,"twitter:image:alt":image_alt or title}
    m=re.search(r'<head\b[^>]*>(.*?)</head\s*>',raw,re.I|re.S)
    if not m: raise ValueError("missing static head")
    esc=lambda x:html.escape(str(x),quote=True)
    block="".join('<meta '+("property" if k.startswith("og:") else "name")+'="'+k+'" content="'+esc(v)+'">' for k,v in values.items())
    # Only metadata in HEAD is modified, and insertion is early for crawlers.
    head=SOCIAL.sub("",m[1])
    charset=re.search(r'<meta\b[^>]*\bcharset\b[^>]*>',head,re.I)
    pos=charset.end() if charset else 0
    return raw[:m.start(1)]+head[:pos]+block+head[pos:]+raw[m.end(1):]
def cards(root):
    out={}
    for name in ("blog.html","blog-en.html"):
        for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+\.html)["\'][^>]*>(.*?)</a>',(root/name).read_text(encoding="utf-8"),re.I|re.S):
            imgs=Parsed(m[2]).images
            if imgs: out[urlsplit(m[1]).path.lstrip("/")]=imgs[0]
    return out
def inventory(root):
    paths=sorted(set(root.glob("blog-*.html"))|set(root.glob("journal-20*.html")))
    result={}; redirects=[]
    for p in paths:
        if p.name=="blog-en.html": continue
        raw=p.read_text(encoding="utf-8"); parsed=Parsed(raw)
        if parsed.redirect: redirects.append(p.name); continue
        result[p.name]=(raw,parsed)
    for name in ("index.html","index-en.html"):
        raw=(root/name).read_text(encoding="utf-8"); result[name]=(raw,Parsed(raw))
    return result,redirects
def repair(root=ROOT,download=False):
    if download:
        banner(root,"webu-home.jpg","WEB DESIGN & DIGITAL")
        banner(root,"webu-journal.jpg","JOURNAL")
    allpages,redirects=inventory(root); listing=cards(root); groups={}
    for name,(raw,parsed) in allpages.items():
        if name.startswith("index"): continue
        choices=[i for i in parsed.images if local_path(i.get("src")) or PEXELS.fullmatch(i.get("src") or "")]
        if name in listing: choices.append(listing[name])
        if parsed.first("og:image"): choices.append({"src":parsed.first("og:image"),"alt":parsed.first("og:image:alt")})
        groups.setdefault(group(name),[]).append((name,choices))
    assignments={}; missing=[]; sources={}
    for key,members in groups.items():
        chosen=None; chosen_src=""; chosen_alt=""
        for name,choices in sorted(members,key=lambda item:item[0].endswith("-en.html")):
            for img in choices:
                src=img.get("src",""); p=candidate(src,root,download)
                if p and not p.endswith(("webu-journal.jpg","webu-home.jpg")):
                    chosen,chosen_src,chosen_alt=p,src,img.get("alt",""); break
            if chosen: break
        if not chosen:
            chosen=fallback(root); missing.append(key)
        if PEXELS.fullmatch(chosen_src or ""):
            sources[chosen]={"source":chosen_src,"license":"https://www.pexels.com/license/"}
        for name,choices in members:
            alt=next((x.get("alt","") for x in choices if candidate(x.get("src",""),root,False)==chosen and x.get("alt")),None)
            assignments[name]=(chosen,alt or (chosen_alt if chosen else "") or "WEBU Journal")
    changed=0
    for name,(raw,parsed) in allpages.items():
        home=name.startswith("index")
        p,alt=(fallback(root,True),"WEBU – web design and digital services") if home else assignments[name]
        title=parsed.first("og:title") or title_of(raw)
        desc=parsed.first("description") or parsed.first("og:description") or title
        url=SITE if name=="index.html" else SITE+name
        updated=rewrite(raw,title,desc,url,not home,SITE+p,alt,root)
        if updated!=raw:
            (root/name).write_text(updated,encoding="utf-8"); changed+=1
    print(json.dumps({"article_pages":len(allpages)-2,"article_groups":len(groups),"redirect_aliases":len(redirects),
          "changed_pages_including_home":changed,"fallback_article_groups":missing,"copied_pexels_sources":sources},ensure_ascii=False),flush=True)
    return validate(root)
def validate(root=ROOT,live=False):
    allpages,redirects=inventory(root); errors=[]; imgs={}; pairs={}
    for name,(raw,parsed) in allpages.items():
        for k in REQUIRED:
            if len(parsed.meta.get(k,[]))!=1 or not parsed.first(k): errors.append(name+": missing/duplicate "+k)
        src=parsed.first("og:image"); p=local_path(src)
        if not valid(p,root): errors.append(name+": invalid local image "+src); continue
        w,h=jpeg_size((root/p).read_bytes())
        expected=SITE if name=="index.html" else SITE+name
        for k,v in {"og:image:secure_url":src,"twitter:image":src,"og:image:width":str(w),"og:image:height":str(h),"og:image:type":"image/jpeg","twitter:card":"summary_large_image","og:url":expected}.items():
            if parsed.first(k)!=v: errors.append(name+": incorrect "+k)
        imgs[src]=(w,h)
        if not name.startswith("index"):
            g=group(name)
            if g in pairs and pairs[g]!=src: errors.append(name+": SK/EN image mismatch")
            pairs[g]=src
    if live and not errors:
        robots=RobotFileParser(); raw,_,_=fetch(SITE+"robots.txt"); robots.parse(raw.decode().splitlines())
        def check_page(item):
            name,(_,expected)=item; url=SITE if name=="index.html" else SITE+name
            try:
                if not robots.can_fetch(UA,url): raise ValueError("robots denied")
                data,ctype,final=fetch(url)
                if ctype!="text/html" or final!=url: raise ValueError("unexpected final URL/type "+final)
                actual=Parsed(data.decode("utf-8"))
                for k in REQUIRED:
                    if actual.meta.get(k)!=expected.meta.get(k): raise ValueError("live metadata mismatch "+k)
                return None
            except Exception as exc: return url+": "+str(exc)
        def check_img(item):
            url,dimensions=item
            try:
                for agent in (UA,"facebookexternalhit/1.1"):
                    if not robots.can_fetch(agent,url): raise ValueError("robots denied")
                    data,ctype,final=fetch(url,agent)
                    if ctype!="image/jpeg" or final!=url or jpeg_size(data)!=dimensions: raise ValueError("image MIME, redirect or size mismatch")
                return None
            except Exception as exc: return url+": "+str(exc)
        with ThreadPoolExecutor(max_workers=4) as pool:
            errors.extend(x for x in pool.map(check_page,allpages.items()) if x)
            errors.extend(x for x in pool.map(check_img,imgs.items()) if x)
        # Existing redirects are preserved, not converted into duplicate indexable articles.
    print(json.dumps({"mode":"live" if live else "local","article_pages":len(allpages)-2,
         "home_pages":2,"redirect_aliases":len(redirects),"unique_images":len(imgs),"errors":errors},ensure_ascii=False),flush=True)
    return not errors
if __name__=="__main__":
    ap=argparse.ArgumentParser(); ap.add_argument("--repair",action="store_true"); ap.add_argument("--live",action="store_true")
    args=ap.parse_args()
    sys.exit(0 if (repair(download=True) if args.repair else validate(live=args.live)) else 1)
