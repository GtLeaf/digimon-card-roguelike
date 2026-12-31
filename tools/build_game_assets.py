from pathlib import Path
from PIL import Image,ImageDraw
import json
from sprite_recolor import RECOLORS,recolor
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'assets/vendor/digimon-ds/original';OUT=ROOT/'public/sprites';SPARE=ROOT/'assets/spare/sprites'
for folder in (OUT,SPARE):folder.mkdir(parents=True,exist_ok=True)
names=['Gotsumon','Betamon','Monodramon','Clockmon','Seadramon','Gekomon','Devimon','SkullGreymon','Machinedramon','Terriermon','Galgomon','Rapidmon','BlackRapidmon','SaintGalgomon','BlackSaintGalgomon','BlackWarGrowlmon','ChaosDukemon','Guilmon','Growlmon','WarGrowlmon','Dukemon','Megidramon','Renamon','Kyubimon','Taomon','Sakuyamon','Kuzuhamon','Goblimon','Mushmon','Hagurumon','PicoDevimon','Bakemon','Impmon','Devidramon','Dokugumon','Sinduramon','Ogremon','Leomon','Andromon','IceDevimon','Vajramon','Beelzebumon','Lopmon','Knightmon','Phantomon','Kuramon','Diaboromon','PawnChessmonBlack','PawnChessmonWhite','KnightChessmonBlack','KnightChessmonWhite','RookChessmon','BishopChessmon','Keramon','Chrysalimon','Infermon','Armageddemon','Lilithmon','Barbamon','Belphemon','Daemon','GranDracmon','Leviamon','Sorcerymon','Matadormon','Vamdemon','VenomMyotismon','BelialVamdemon','BeelzebumonBlaster']
meta={}
def clear_backing(im):
 # 斗牛士兽的原图垫着白底，去掉它；画里最亮的白是 248。
 if im.getpixel((0,0))==(255,255,255,255):im.putdata([(0,0,0,0) if min(p[:3])>250 else p for p in im.getdata()])
 return im
def save_sheet(sheet,name):
 # public/ 会整个下载到玩家手机上供离线使用，所以只更新游戏已经用到的序列帧，其余写进备用目录。
 file=name+'-sheet.png';sheet.save((OUT if (OUT/file).exists() else SPARE)/file)
def content_box(sheet,count):
 # 各帧实际画面的并集（左、上、右、下），界面据此把立绘缩放到合适大小。
 boxes=[sheet.crop((i*256,0,(i+1)*256,256)).getbbox() for i in range(count)]
 return [min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes)]
for name in [*names,*RECOLORS]:
 base,table=RECOLORS.get(name,(name,{}))
 p=next(SOURCE.rglob(base+'.gif'));frames=[];dur=[]
 with Image.open(p) as im:
  for i in range(im.n_frames):
   im.seek(i);frames.append(recolor(clear_backing(im.convert('RGBA').copy()),table));dur.append(im.info.get('duration',200))
 boxes=[f.getbbox() for f in frames];box=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
 w,h=box[2]-box[0],box[3]-box[1];factor=2 if max(w,h)<=80 else 1
 while w*factor>240 or h*factor>220:factor*=.9
 fw,fh=round(w*factor),round(h*factor);sheet=Image.new('RGBA',(256*len(frames),256))
 for i,f in enumerate(frames):
  crop=f.crop(box).resize((fw,fh),Image.Resampling.NEAREST);canvas=Image.new('RGBA',(256,256));canvas.paste(crop,((256-fw)//2,224-fh));sheet.paste(canvas,(i*256,0))
  if i==0:crop.save(SPARE/(name.lower()+'.png'))
 save_sheet(sheet,name.lower());meta[name.lower()]={'frames':len(frames),'duration':sum(dur),
  # 原画的一个像素在序列帧里占几个像素：小体型的是放大一倍存的。界面除掉它，各数码兽才是同一个比例。
  'pixel':round(factor,4),'box':content_box(sheet,len(frames)),'source':p.relative_to(ROOT).as_posix()}
for index,name in enumerate(['scout','replica','corrupt','sentinel','devourer','core']):
 frames=[]
 for i in range(4):
  img=Image.new('RGBA',(256,256));d=ImageDraw.Draw(img);cy=134+(i%2)*2;cx=128;r=44+index*4
  for j in range(6):
   x=cx-r-28+j*22;y=cy-60+(j%2)*18;d.rectangle((x,y,x+8,cy+r+24),fill='#8f3c3f')
  d.polygon([(cx,cy-r-22),(cx+r+12,cy),(cx+r//2,cy+r),(cx-r//2,cy+r),(cx-r-12,cy)],fill='#c85e57',outline='#efaa77',width=4)
  d.rectangle((cx-r+16,cy-14,cx+r-16,cy+16),fill='#201f28');d.rectangle((cx-16,cy-7,cx+16,cy+9),fill='#f4dfa2');d.rectangle((cx-5,cy-5,cx+5,cy+7),fill='#fff9de');frames.append(img)
 sheet=Image.new('RGBA',(1024,256))
 for i,f in enumerate(frames):sheet.paste(f,(i*256,0))
 save_sheet(sheet,name);frames[0].crop(frames[0].getbbox()).save(SPARE/(name+'.png'));meta[name]={'frames':4,'duration':1000,'pixel':1,'box':content_box(sheet,4),'source':'original-procedural-art'}
(ROOT/'src/game/sprites.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');print('Game sprites prepared:',len(meta))
