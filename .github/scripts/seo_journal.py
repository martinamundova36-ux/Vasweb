#!/usr/bin/env python3
"""Conservative, repeatable SEO metadata maintenance for WEBU Journal."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
import html, json, re, sys, subprocess
ROOT=Path(__file__).resolve().parents[2]
SITE="https://www.webu.sk/"
ARTICLES=sorted(p for p in ROOT.glob("blog-*.html") if p.name!="blog-en.html" and 'http-equiv="refresh"' not in p.read_text(encoding="utf-8").lower())
BEGIN="<!-- WEBU-SEO-START -->"
END="<!-- WEBU-SEO-END -->"
class Parser(HTMLParser):
    def __init__(self):
        super().__init__();self.images=[];self.links=[]
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=="img":self.images.append(d)
        if tag=="a" and d.get("href"):self.links.append(d["href"])
def text(s):
    return html.unescape(re.sub(r"<[^>]+>","",s)).strip()
def seo_title(title, limit=60):
    """Short search-result title; never modify an article's visible H1."""
    title = re.sub(r"\s+", " ", html.unescape(title)).strip()
    # Preserve a meaningful distinguishing suffix (also used by isolated test fixtures).
    marker = " TEST ONLY" if title.endswith(" TEST ONLY") else ""
    if marker:
        title = title[:-len(marker)].rstrip()
    suffix = marker + " | WEBU"
    # Human-edited search snippets for headlines that cannot be shortened cleanly
    # at a phrase boundary. Keep the visible H1 and article body unchanged.
    curated = {
        "How Small Businesses Can Adopt Generative AI Without Chaos": "Small Business Generative AI Without Chaos",
        "Trust in Online Reviews: Why Five Stars Are Not Enough": "Online Reviews: Why Five Stars Are Not Enough",
        "Digital Colposcopy, Telemedicine, and Artificial Intelligence in Modern Cervical Screening": "Digital Colposcopy, Telemedicine and AI",
        "Management Accounting Transformation in the Era of Artificial Intelligence: A Critical Review": "AI and the Future of Management Accounting",
        "The Impact of Bank Complaint Resolution on Customer Behaviour: Insights from a New Study": "Bank Complaints and Customer Behaviour",
        "From Feedback to Design: Why User Data Often Fails to Shape Space": "Why User Feedback Fails to Shape Spaces",
        "Personality, Journey Design, and Omnichannel Trust in Value Co-Creation": "Personality and Trust in Omnichannel Journeys",
        "The Influence of Business Owner Leadership and Financial Literacy on Employee Productivity in MSMEs": "Leadership, Financial Literacy and Productivity",
        "Artificial Intelligence in Project Portfolio Management: What New Research Reveals": "AI in Project Portfolio Management",
        "A Configurational Analysis of New Farmers' Marketing Competence and Performance": "Marketing Skills and Performance of New Farmers",
        "Digitálny lídring a výkonnosť firiem v cestovnom ruchu: Čo hovorí nový výskum": "Digitálne vedenie a výkon firiem v turizme",
        "Digitálne vedenie a výkonnosť firiem v cestovnom ruchu: Čo hovorí nový výskum": "Digitálne vedenie a výkon firiem v turizme",
        "Digital Leadership and Corporate Performance in Tourism SMEs: What the New Research Shows": "Digital Leadership in Tourism SMEs",
    }
    if title in curated and len(curated[title] + suffix) <= limit:
        return curated[title] + suffix
    budget = limit - len(suffix)
    if len(title) <= budget:
        return title + suffix
    # Prefer a complete, meaningful first clause to an arbitrary mid-word cut.
    for separator in (": ", " – ", " — ", " - ", "? "):
        head = title.split(separator, 1)[0].strip()
        if 24 <= len(head) <= budget:
            return head + suffix
    candidate = title[:budget + 1].rsplit(" ", 1)[0].rstrip(" ,:;–—-")
    if len(candidate) < 22:
        candidate = title[:budget].rstrip(" ,:;–—-")
    return candidate + suffix

def meta(s,name):
    for tag in re.findall(r"<meta\b[^>]*>",s,re.I):
        if re.search(r'\bname=["\']'+name+r'["\']',tag,re.I):
            m=re.search(r'\bcontent=["\'](.*?)["\']',tag,re.I|re.S)
            if m:return html.unescape(m.group(1))
    return ""
def tag(s,kind):
    m=re.search(r"<"+kind+r"\b[^>]*>(.*?)</"+kind+r">",s,re.I|re.S)
    return text(m.group(1)) if m else ""
PAIRS={"blog-5-chyb-na-webstranke.html":"blog-5-website-mistakes-en.html","blog-cena.html":"blog-pricing-business-en.html","blog-dovera.html":"blog-customer-trust-en.html","blog-luxus.html":"blog-luxury-en.html","blog-web.html":"blog-website-roi-en.html","blog-kolko-stoji-webstranka.html":"blog-website-cost-en.html","blog-seo-webstranky.html":"blog-seo-websites-en.html"}
def alternate(p):
    pairs={**PAIRS, **{v:k for k,v in PAIRS.items()}}
    n=p.name
    other=ROOT/pairs.get(n, n[:-8]+".html" if n.endswith("-en.html") else n[:-5]+"-en.html")
    return other if other.is_file() else None

def dates(p,s):
    existing=[]
    for raw in re.findall(r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',s,re.S|re.I):
        try:
            obj=json.loads(raw)
            if obj.get("@type")=="BlogPosting":existing.append(obj)
        except (ValueError,AttributeError):pass
    published=next((j["datePublished"] for j in existing if j.get("datePublished")),None)
    if not published:
        date=re.search(r"-(20\d{2})-(\d{2})-(\d{2})(?:-en)?\.html$",p.name)
        if date:published="-".join(date.groups())
    # Earliest tracked appearance is evidence for legacy publication dates.
    if not published:
        result=subprocess.run(["git","log","--follow","--diff-filter=A","--format=%as","--",p.name],cwd=ROOT,capture_output=True,text=True,check=True)
        published=next(iter(result.stdout.splitlines()),None)
    if not published:raise ValueError("No evidenced publication date: "+p.name)
    modified=next((j["dateModified"] for j in existing if j.get("dateModified")),None)
    return published,modified

def strip_article_schema(s):
    def keep(m):
        try:return "" if json.loads(m.group(1)).get("@type")=="BlogPosting" else m.group(0)
        except (ValueError,AttributeError):return m.group(0)
    s=re.sub(re.escape(BEGIN)+r".*?"+re.escape(END),"",s,flags=re.S)
    return re.sub(r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',keep,s,flags=re.S|re.I)

def social(s,title,desc,url,article=True,image=None,image_alt=""):
    s=re.sub(r'<meta\b[^>]*(?:name|property)=["\'](?:og:[^"\']*|twitter:[^"\']*)["\'][^>]*>',"",s,flags=re.I)
    values={"og:type":"article" if article else "website","og:site_name":"WEBU","og:title":title,"og:description":desc,"og:url":url,"twitter:card":"summary","twitter:title":title,"twitter:description":desc}
    if image:
        values.update({"og:image":image,"og:image:alt":image_alt,"twitter:card":"summary_large_image","twitter:image":image,"twitter:image:alt":image_alt})
        if image.startswith(SITE+"assets/journal/") and image.endswith("-social.jpg"):
            values.update({"og:image:width":"1280","og:image:height":"720","og:image:type":"image/jpeg"})
    fragment="".join('<meta '+('property' if k.startswith('og:') else 'name')+'="'+k+'" content="'+html.escape(v,quote=True)+'">' for k,v in values.items())
    return s.replace("</head>",fragment+"</head>",1)

def card_images():
    """Use the same editorial picture already assigned to the article in the listing."""
    images={}
    for listing in ("blog.html","blog-en.html"):
        for match in re.finditer(r'<a\b[^>]*href=["\'](/[^"\']+\.html)["\'][^>]*>(.*?)</a>',(ROOT/listing).read_text(encoding="utf-8"),re.I|re.S):
            parser=Parser();parser.feed(match.group(2))
            if parser.images:
                img=parser.images[0]
                if img.get("src","").startswith(("/assets/journal/","https://images.pexels.com/photos/")):
                    images[match.group(1).lstrip("/")]=img
    return images

def fallback_image(lang):
    return {"src":"/assets/journal/website-review-social.jpg","alt":"Web design work on a laptop" if lang=="en" else "Práca s návrhom webovej stránky na notebooku"}

def image_url(hero):
    src=hero["src"]
    return SITE+src.lstrip("/") if src.startswith("/") else src

def repair_legacy_social(cards):
    changed=0
    for p in sorted(ROOT.glob("journal-20*.html")):
        s=p.read_text(encoding="utf-8")
        if 'http-equiv="refresh"' in s.lower():continue
        lang="en" if p.name.endswith("-en.html") else "sk"
        title=tag(s,"h1") or tag(s,"title")
        desc=meta(s,"description") or title
        parser=Parser();parser.feed(s)
        hero=next((i for i in parser.images if i.get("src","").startswith(("/assets/journal/","https://images.pexels.com/photos/"))),None) or cards.get(p.name) or fallback_image(lang)
        updated=social(s,title,desc,SITE+p.name,image=image_url(hero),image_alt=hero.get("alt",""))
        if updated!=s:
            p.write_text(updated,encoding="utf-8");changed+=1
    return changed

def main():
    cards=card_images()
    errors=[];changed=repair_legacy_social(cards);warnings=[]
    for p in ARTICLES:
        s=p.read_text(encoding="utf-8")
        lang="en" if re.search(r'<html[^>]*lang=["\']en',s[:300],re.I) else "sk"
        title=tag(s,"h1") or tag(s,"title")
        desc=meta(s,"description")
        if not desc:
            m=re.search(r"<p\b[^>]*>(.*?)</p>",s,re.I|re.S)
            desc=text(m.group(1))[:155] if m else title
        desc=desc[:160]
        if not title:errors.append(p.name+": missing heading/title");continue
        # SEO-only: the displayed headline and editorial text remain unchanged.
        short_title=seo_title(title)
        old_title=re.search(r"<title\b[^>]*>.*?</title>",s,re.I|re.S)
        if not old_title:errors.append(p.name+": missing HTML title");continue
        s=s[:old_title.start()]+ "<title>"+html.escape(short_title)+"</title>" +s[old_title.end():]
        url=SITE+p.name
        other=alternate(p)
        parser=Parser();parser.feed(s)
        for href in parser.links:
            u=urlsplit(href)
            if u.scheme or u.netloc or href.startswith(("#","mailto:","tel:")):continue
            local=u.path.lstrip("/")
            if local.endswith(".html") and not (ROOT/local).exists():errors.append(p.name+": broken link "+local)
        for img in parser.images:
            if not img.get("alt"):warnings.append(p.name+": image missing alt")
        # Accept a verified Pexels editorial hero as well as optimized local photos.
        # The old local-only check stripped image metadata from newly authored pages.
        hero=next((i for i in parser.images if i.get("src", "").startswith(("/assets/journal/","https://images.pexels.com/photos/"))),None) or cards.get(p.name) or fallback_image(lang)
        image=image_url(hero)
        schema={"@context":"https://schema.org","@type":"BlogPosting","headline":title,"description":desc,"inLanguage":lang,"mainEntityOfPage":{"@type":"WebPage","@id":url},"url":url,"publisher":{"@type":"Organization","name":"WEBU","url":SITE},"author":{"@type":"Person","name":"Martina Mundová"}}
        schema['citation']=[h for h in parser.links if h.startswith(('https://doi.org/','https://www.w3.org/','https://developers.google.com/','https://www.itl.nist.gov/','https://openstax.org/','https://credibility.stanford.edu/','https://www.pcisecuritystandards.org/','https://web.dev/'))]
        if image:schema["image"]={"@type":"ImageObject","url":image,"width":1280,"height":720,"caption":hero.get("alt","")}
        published,modified=dates(p,s)
        schema["datePublished"]=published
        if modified:schema["dateModified"]=modified
        s=strip_article_schema(s)
        fragment=BEGIN+'<script type="application/ld+json">'+json.dumps(schema,ensure_ascii=False).replace("<","\\u003c")+'</script>'+END
        if BEGIN in s and END in s:s=re.sub(re.escape(BEGIN)+r".*?"+re.escape(END),lambda _:fragment,s,flags=re.S)
        else:s=s.replace("</head>",fragment+"</head>",1)
        # Normalize canonical and bilingual alternates; preserve existing stylesheet and content.
        s=re.sub(r'<link\b(?=[^>]*\brel=["\'](?:canonical|alternate)["\'])[^>]*>',"",s,flags=re.I)
        links='<link rel="canonical" href="'+html.escape(url,quote=True)+'">'
        if other:
            sk=p if lang=="sk" else other
            en=p if lang=="en" else other
            # Avoid false language pairs when an old filename has an unrelated counterpart.
            other_s=other.read_text(encoding="utf-8")
            other_lang="en" if re.search(r'<html[^>]*lang=["\']en',other_s[:300],re.I) else "sk"
            if other_lang!=lang:
                links+=''.join('<link rel="alternate" hreflang="'+l+'" href="'+SITE+f.name+'">' for l,f in (("sk",sk),("en",en),("x-default",sk)))
            else:warnings.append(p.name+": language pair has same language")
        s=s.replace("</head>",links+"</head>",1)
        s=social(s,title,desc,url,image=image,image_alt=hero.get("alt",""))
        if '/journal-share.js' not in s:s=s.replace('</body>','<script src="/journal-share.js?v=20261104-seo2" defer></script></body>')
        if not meta(s,"description"):
            s=s.replace("</head>",'<meta name="description" content="'+html.escape(desc,quote=True)+'"></head>',1)
        if s!=p.read_text(encoding="utf-8"):
            p.write_text(s,encoding="utf-8");changed+=1
    print("SEO articles checked",len(ARTICLES),"updated",changed,"warnings",len(warnings),"errors",len(errors))
    for x in warnings[:30]:print("WARN",x)
    for x in errors[:40]:print("ERROR",x)
    if errors:sys.exit(1)
if __name__=="__main__":main()
