import soundfile as sf, numpy as np, librosa, librosa.display, matplotlib, sys
matplotlib.use('Agg'); import matplotlib.pyplot as plt
TAG=sys.argv[1] if len(sys.argv)>1 else '200'; BPM=float(TAG); BAR=240/BPM
y,sr=sf.read(f'out/We_Are_Young_ZAEVEN_Remix_Uptempo_Festival_{TAG}BPM.wav'); m=y.mean(1)
secs=[("Intro",0),("Kick-Tease",8),("Verse",16),("Build 1",24),("DROP 1",32),("Drop 1b",48),("Break",64),("Build 2",80),("DROP 2",96),("Drop 2b",112),("Outro",128),("End",132)]
fig,ax=plt.subplots(3,1,figsize=(22,11),gridspec_kw=dict(height_ratios=[3,1.2,1.2]))
S=librosa.amplitude_to_db(np.abs(librosa.stft(librosa.resample(m,orig_sr=sr,target_sr=22050),n_fft=2048,hop_length=512)),ref=np.max)
librosa.display.specshow(S,sr=22050,hop_length=512,x_axis='time',y_axis='log',ax=ax[0],cmap='magma',vmin=-70)
bus={k:sf.read(f'work/bus_{TAG}_{k}.wav')[0].mean(1) for k in ['kick','music','vocals','fx']}
nb=int(len(m)/sr/BAR)+1
t=np.arange(nb)*BAR
for k,c in zip(bus,['red','cyan','yellow','gray']):
    r=[20*np.log10(np.sqrt(np.mean(bus[k][int(i*BAR*sr):int((i+1)*BAR*sr)]**2))+1e-6) for i in range(nb)]
    ax[1].step(t,r,where='post',label=k,color=c)
ax[1].set_ylim(-50,0); ax[1].legend(loc='lower left',ncol=4); ax[1].set_ylabel('bus RMS dB / bar'); ax[1].set_facecolor('#222')
st=[20*np.log10(np.sqrt(np.mean(m[int(i*BAR*sr):int((i+1)*BAR*sr)]**2))+1e-6) for i in range(nb)]
ax[2].step(t,st,where='post',color='white'); ax[2].set_facecolor('#222'); ax[2].set_ylabel('master RMS dB'); ax[2].set_ylim(-30,0)
for a in ax:
    for n,b in secs:
        a.axvline(b*BAR,color='lime',lw=1)
for n,b in secs: ax[0].text(b*BAR+0.3,8000,n,color='lime',fontsize=11,weight='bold')
for a in ax: a.set_xlim(0,len(m)/sr)
plt.tight_layout(); plt.savefig(f'work/review_{TAG}.png',dpi=60)
print("bar RMS master:", ' '.join(f"{v:.0f}" for v in st))
