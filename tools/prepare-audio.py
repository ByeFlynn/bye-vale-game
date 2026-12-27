"""从已保存的原始录音制作配乐和定长音效片段。依赖 numpy、imageio_ffmpeg。"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import wave
import io
import zipfile

import numpy as np

root=Path(__file__).resolve().parents[1]
source=root/'.qa/audio/originals'
assets=root/'public/audio'
out=root/'proof/声音'
assets.mkdir(parents=True,exist_ok=True)
out.mkdir(parents=True,exist_ok=True)
fs=48000
ffmpeg=os.environ.get('FFMPEG') or shutil.which('ffmpeg')
if not ffmpeg:
    import imageio_ffmpeg
    ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()

def read(name):
    with wave.open(str(source/(name+'.wav')),'rb') as src:
        assert src.getsampwidth()==2 and src.getframerate()==fs
        return np.frombuffer(src.readframes(src.getnframes()),dtype='<i2').astype('f').reshape(-1,src.getnchannels())/32768

def decibels(a):
    return 20*np.log10(max(a,1e-8))

def ends(x,start,end):
    # 短淡入只消除剪口，保留鞋跟与机关的瞬态。
    a,b=round(start*fs),round(end*fs)
    x[:a]*=np.sin(np.linspace(0,np.pi/2,a))**2
    x[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2

def run(*args,data=None):
    return subprocess.run([ffmpeg,'-v','error','-y',*args],input=data,stdout=subprocess.PIPE,check=True).stdout

def score():
    music=read('yue')
    # 用相邻乐句的均方根控制缓慢的增益变化，给脚步与交互留出空间。
    energy=(music.reshape(-1,fs//10,2)**2).mean(axis=(1,2))
    kernel=np.exp(-.5*(np.arange(-36,37)/12)**2)
    smooth=np.convolve(np.pad(energy,36,mode='edge'),kernel/kernel.sum(),mode='valid')
    lift=np.clip(2.5+(-25-10*np.log10(smooth+1e-8))*.5,-4,10)
    music*=10**(np.interp(np.arange(len(music))/4800-.5,np.arange(len(lift)),lift)[:,None]/20)
    music*=min(1,.82/abs(music).max())
    for ch in music.T:ends(ch,.007,.24)
    wav=out/'月照桃溪.wav'
    mp3=out/'月照桃溪.mp3'
    run('-f','f32le','-ar',str(fs),'-ac','2','-i','pipe:0','-c:a','pcm_s16le',wav,data=music.astype('<f4').tobytes())
    run('-i',wav,'-metadata','title=月照桃溪','-metadata','album=月照桃源','-c:a','libmp3lame','-q:a','2',mp3)
    decoded=run('-i',mp3,'-f','f32le','-ac','2','-ar',str(fs),'pipe:1')
    assert abs(len(decoded)//8-len(music))<1200
    shutil.copyfile(mp3,assets/'moon.mp3')
    print('曲长',len(music)/fs,'秒，峰值',round(decibels(abs(music).max()),2),'分贝')

samples={k:read(k).mean(axis=1) for k in ['fx','foley','valley','brook']}
pieces=[]
markers={}
cursor=0
def sample(key,source,start,end,db=-15,loop=0,attack=.004,tail=.055):
    global cursor
    x=samples[source][round(start*fs):round(end*fs)].copy()
    x-=x.mean()
    if loop:
        # 在片段内部交叉叠加首尾，循环点落在原始的连续波形上。
        n=round(loop*fs)
        phi=np.linspace(0,np.pi/2,n)
        x[-n:]=x[-n:]*np.cos(phi)+x[:n]*np.sin(phi)
        x=x[n:]
    else:
        ends(x,attack,tail)
    window=fs//20
    level=np.sqrt((x[:len(x)//window*window].reshape(-1,window)**2).mean(axis=1))
    ref=np.mean(level) if loop else level.max()
    x*=min(.82/abs(x).max(),10**(db/20)/ref)
    assert np.isfinite(x).all()
    markers[key]=[round(cursor/fs,6),round(len(x)/fs,6)]
    pieces.extend([x,np.zeros(1920,dtype='f')])
    cursor+=len(x)+1920
    print(key,*markers[key],round(decibels(abs(x).max()),1))

score()
for i,t in enumerate([.05,.53,1.05,1.54,2.05,2.53]):
    sample('step'+str(i),'foley',t,t+.255,-16,attack=.002)
sample('silk','foley',5.755,6.26,-18)
sample('ratchet','foley',7.70,8.19)
sample('dial','foley',9.15,9.65)
sample('latch','foley',10.89,11.39)
sample('sluice','foley',11.56,12.96,-17)
sample('land','foley',14,14.4,-15)
sample('draw','fx',0,2.08,-15,attack=.001,tail=.19)
sample('rush','fx',2.88,4.46,-15,tail=.21)
sample('jade','fx',5.68,7.32,-17,tail=.22)
sample('aura','fx',8.88,11.82,-17,attack=.055,tail=.26)
sample('gate','fx',11.99,15.87,-15,tail=.39)
sample('sheath','fx',15.95,16.37,-15,attack=.002)
sample('birds','valley',.09,9.51,-22,.82)
sample('air','valley',11.4,21.8,-21,1.18)
sample('crane','valley',22.95,24.85,-20,attack=.09,tail=.34)
sample('wing','valley',27.16,30.77,-19,attack=.22,tail=.45)
sample('water','brook',.38,11.81,-20,1.27)
bank=np.concatenate(pieces)
run('-f','f32le','-ar',str(fs),'-ac','1','-i','pipe:0','-ar','32000','-c:a','pcm_s16le',assets/'valley.wav',data=bank.astype('<f4').tobytes())
(root/'src/audio-bank.json').write_text(json.dumps(markers,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# 音效包沿用实机切点，分别保留每个动作和可独立循环的环境声。
names=['青石脚步'+str(i+1) for i in range(6)]+['拂袖','木轮转齿','旋钮','开闸','水闸放水','踏地','出鞘','破风','玉佩','聚灵','仙门钟响','归鞘','林间鸟鸣','山风','鹤鸣','振翅','溪水']
assert len(names)==len(markers)
with wave.open(str(assets/'valley.wav'),'rb') as raw,zipfile.ZipFile(out/'桃源音效.zip','w',zipfile.ZIP_DEFLATED) as archive:
    sr=raw.getframerate()
    for i,(label,(t,d)) in enumerate(zip(names,markers.values()),1):
        data=io.BytesIO()
        raw.setpos(round(t*sr))
        with wave.open(data,'wb') as track:
            track.setparams(raw.getparams())
            track.writeframes(raw.readframes(round(d*sr)))
        archive.writestr(f'{i:02d}-{label}.wav',data.getvalue())
