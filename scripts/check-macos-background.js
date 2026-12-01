// Integration test: sends F20 only to our own invisible test app.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync,spawn}=require('node:child_process');
const {createBackend}=require('../src/backend');
async function main() {
  if(process.platform!=='darwin') throw new Error('macOS only');
  const backend=createBackend(path.join(__dirname,'../native'));
  const permission=await backend('permission');
  if(!permission.granted) throw new Error('Accessibility permission required for integration test.');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anti-sleep-probe-'));
  let probe;
  try {
    const bundle=path.join(dir,'AntiSleepProbe.app','Contents');
    fs.mkdirSync(path.join(bundle,'MacOS'),{recursive:true});
    fs.writeFileSync(path.join(bundle,'Info.plist'),`<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>local.antisleep.testprobe</string><key>CFBundleExecutable</key><string>probe</string><key>LSUIElement</key><true/></dict></plist>`);
    const source=path.join(dir,'probe.m');
    fs.writeFileSync(source,`#import <Cocoa/Cocoa.h>
@interface Probe : NSApplication @end
@implementation Probe
- (void)sendEvent:(NSEvent *)event {
  if(event.type==NSEventTypeKeyDown && event.keyCode==90) {
    NSString *front=NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier ?: @"";
    NSData *data=[NSJSONSerialization dataWithJSONObject:@{@"receivedF20":@YES,@"active":@(self.active),@"frontmost":front} options:0 error:nil];
    puts([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding].UTF8String);fflush(stdout);
    [self terminate:nil];
  }
  [super sendEvent:event];
}
@end
int main() { @autoreleasepool {
  Probe *app=[Probe sharedApplication];[app setActivationPolicy:NSApplicationActivationPolicyAccessory];
  puts("READY");fflush(stdout);[app run];
}return 0;}`);
    const exe=path.join(bundle,'MacOS','probe');
    execFileSync('clang',['-fobjc-arc','-framework','Cocoa',source,'-o',exe]);
    const result=await new Promise((resolve,reject)=>{
      probe=spawn(exe,[],{stdio:['ignore','pipe','pipe']});
      let output='',sent=false;
      const timeout=setTimeout(()=>{probe.kill();reject(new Error('No F20 received within 10s.'));},10000);
      probe.on('error',e=>{clearTimeout(timeout);reject(e);});
      probe.stdout.on('data',chunk=>{
        output+=chunk.toString();
        if(output.includes('READY')&&!sent) {
          sent=true;
          // Let NSApplication finish launching before posting.
          setTimeout(()=>backend('pulse','local.antisleep.testprobe').catch(e=>{clearTimeout(timeout);probe.kill();reject(e);}),300);
        }
      });
      probe.on('exit',()=>{
        clearTimeout(timeout);
        try {resolve(JSON.parse(output.split('\n').find(line=>line.startsWith('{'))));}
        catch {reject(new Error('Probe did not report input. '+output));}
      });
    });
    if(!result.receivedF20 || result.active || result.frontmost==='local.antisleep.testprobe') throw new Error('Background delivery failed: '+JSON.stringify(result));
    console.log(JSON.stringify({backgroundDelivery:'passed',...result}));
  } finally {
    if(probe && probe.exitCode===null) probe.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
