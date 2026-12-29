"""Offline voice clips with eSpeak NG. Rebuild only if wording changes."""
import espeakng_loader as loader,ctypes as c,subprocess as sp,json
from pathlib import Path
lib=c.CDLL(loader.get_library_path())
rate=lib.espeak_Initialize(2,0,str(loader.get_data_path()).encode(),0)
out=Path('public/voice');out.mkdir(exist_ok=True)
@c.CFUNCTYPE(c.c_int,c.c_void_p,c.c_int,c.c_void_p)
def callback(w,n,e):
 if w and n:parts.append(c.string_at(w,n*2))
 return 0
lib.espeak_SetSynthCallback(callback)
lib.espeak_SetParameter(1,145,0)
texts={
 'en':['Batch alert. Check the original report with a pharmacist.','Possible match. Check the printed code again.','No entry in the saved list. Safety is unknown. Check the original source with a pharmacist.','Unable to read. Please try again.'],
 'hi':['बैच सूची में है। फार्मासिस्ट से जाँच कराएँ।','संभावित मिलान। बैच नंबर दोबारा जाँचें।','सूची में नहीं मिला। सुरक्षा की पुष्टि नहीं हुई है। फ़ार्मासिस्ट के साथ मूल सूचना जाँचें।','नंबर साफ़ नहीं है। दोबारा स्कैन करें।'],
 'mr':['बॅच यादीत आहे. फार्मासिस्टकडून तपासून घ्या.','संभाव्य जुळणी. बॅच क्रमांक पुन्हा तपासा.','यादीत आढळले नाही. सुरक्षिततेची खात्री नाही. फार्मासिस्टसोबत मूळ सूचना तपासा.','क्रमांक स्पष्ट नाही. पुन्हा स्कॅन करा.']}
for code,lines in texts.items():
 assert lib.espeak_SetVoiceByName(code.encode())==0
 for i,line in enumerate(lines):
  parts=[];s=line.encode()
  assert lib.espeak_Synth(s,len(s)+1,0,1,0,1,None,None)==0
  sp.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','1','-i','pipe:','-b:a','48k',str(out/f'{code}{i}.mp3')],input=b''.join(parts),check=True)
