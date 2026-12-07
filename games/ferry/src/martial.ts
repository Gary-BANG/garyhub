// Pose numbers 0–7 are the hand strikes, 8–15 are the kicks and aerial finisher.
type Beat = {t:number; move:string; power:number};
export function martialPlan(slot:number,up:boolean,rate:number){
  const keys:{t:number;p:number;x:number;z:number;dir:number}[]=[];
  const beats:Beat[]=[];
  const key=(t:number,p:number,x=0,z=0,dir=1)=>keys.push({t,p,x:x*58,z:z*58,dir});
  const hit=(t:number,move:string,power:number)=>beats.push({t,move,power});
  key(0,1);
  let end=0;
  if(slot===1){
    key(.12,2);hit(.14,"jab",1.55);key(.22,1);
    key(.29,3);hit(.31,"jab",1.75);key(.42,8);
    key(.52,11);hit(.54,"sweep",1.8);end=.84;
    if(up)for(let j=0;j<4;j++){const t=.72+j*.113;
      key(t-.045,5);key(t,j%2?7:3);hit(t,"follow",1.6);end=t+.22;}
  }else if(slot===2){
    key(.10,1);key(.19,12);hit(.20,"upper",1.45);
    key(.31,8);key(.43,9);hit(.44,"side",2.05);end=.76;
    if(up){key(.50,8,.1,.1);key(.66,13,1.05,1.75);key(.73,13,1.45,1.70);
      key(.83,14,1.6,0);hit(.84,"hammer",3.5);key(1.04,14,1.6);end=1.17;}
  }else if(slot===3){
    key(.07,8,.08);key(.18,9,.45);hit(.19,"whip",1.45);
    key(.28,8,.67);key(.39,10,1.0);hit(.40,"whip",1.55);
    key(.49,8,1.16);key(.59,11,1.50);hit(.60,"driveSweep",1.65);end=.86;
    if(up){key(.72,8,1.50);key(.85,9,1.50);hit(.86,"pushKick",2.4);end=1.16;}
  }else{
    key(.04,15);
    for(let j=0;j<10;j++){const t=.14+j*.092;
      key(t,j%3===0?4:j%2?7:3,0,0,j%2?-1:1);hit(t,"flurry",1.55);}
    const release=1.03;
    key(release,up?15:0);
    if(up){
      // Key times below are scaled once at the end. The charge lasts 0.8 game seconds.
      const punch=release+.80*rate;
      key(punch,7);hit(punch,"giant",2.55);end=punch+.34;
    }else end=1.18;
  }
  key(end,0,slot===3?1.5:slot===2&&up?1.6:0);
  keys.forEach(k=>k.t/=rate);beats.forEach(b=>b.t/=rate);
  return {keys,beats,origin:0,fx:[],duration:end/rate};
}
