"""Original 24-bar ambient cue. Run with Python + NumPy and ffmpeg from the project root."""
import numpy as np
import subprocess
sr,beat=32000,60/72
n=round(sr*beat*96)
mix=np.zeros((n,2))
rng=np.random.default_rng(413)
def play(start,key,level,pad=False):
    t=np.arange(sr*(7 if pad else 5))/sr
    f=440*2**((key-69)/12)
    start=round((beat*start+rng.uniform(-.014,.014))*sr)
    for channel in range(2):
        phase=2*np.pi*f*t
        if pad:
            phase=phase*(1+.0018*(channel-.5))+.07*np.sin(2*np.pi*t*4.4)
            env=np.sin(np.pi*t/7)**2
            y=sum(np.sin(phase*k+rng.uniform(0,6.28))/k**1.8 for k in range(1,7))*env
        else:
            y=np.zeros_like(t)
            for k,amp in enumerate([1,.39,.17,.078,.04,.025,.02],1):
                p=phase*k*(1+.000055*k*k)
                y+=amp*(np.sin(p)+.42*np.sin(p*(1+.00083*(2*channel-1))))*np.exp(-t*(.86+.25*k))
            y*=1-np.exp(-150*t)
            y*=np.clip((5-t)*4,0,1)
        mix[(start+np.arange(len(t)))%n,channel]+=level*y
chords=[[38,45,54,57,64],[33,45,52,59,61],[35,42,50,57,61],[31,43,50,57,59],
        [38,45,52,54,61],[42,49,52,57,61],[31,43,50,54,59],[33,45,52,57,59]]
theme=[[66,69,76],[73,71],[69,66,62],[64],[66,69,73],[71,69],[66,64,62],[64,61]]
for bar in range(24):
    i=bar%8
    chord=chords[i]
    for j,key in enumerate(chord):
        play(4*bar-.88,key,.125 if j else .23,True)
    play(4*bar,chord[0]+12,.27)
    if 8<=bar<16:
        for j,k in enumerate([1,2,3,4,3,2]):
            play(4*bar+.5+j*.5,chord[k],.105)
    if bar not in [3,14,19,23]:
        for j,key in enumerate(theme[i]):
            play(4*bar+[.48,1.98,2.77][j],key-(12 if bar>=16 else 0),[.36,.25,.32][j])
# Circular room response keeps the tail across the loop point.
for ch in range(2):
    impulse=np.zeros(n)
    impulse[:sr*4]=rng.normal(size=sr*4)*np.exp(-np.arange(sr*4)/sr*1.7)*.004
    impulse[:1200]=0
    mix[:,ch]+=np.fft.irfft(np.fft.rfft(mix[:,ch])*np.fft.rfft(impulse))
pcm=(mix/np.max(abs(mix))*26000).astype('<i2')
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(sr),'-ac','2','-i','-','-b:a','128k','src/assets/evening.mp3'],input=pcm.tobytes(),check=True)
