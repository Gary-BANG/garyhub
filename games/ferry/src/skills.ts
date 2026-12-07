export const cooldowns = [1.2, 2.0, 2.8, 4.5];
const costs = [
  [[18,24], [20,26], [30,35], [60,75]],
  [[16,24], [18,24], [26,30], [58,72]],
  [[24,30], [24,32], [35,45], [80,100]],
  [[16,20], [20,32], [20,28], [65,80]],
];
export function enhanced(level:number,slot:number){
  return slot>0 && level >= [0,60,70,80,100][slot];
}
export function manaCost(style:number,slot:number,level:number){
  return slot ? costs[style][slot-1][Number(enhanced(level,slot))] : 0;
}
export function rewardHit(p:any){
  p.mp=Math.min(p.maxMp,p.mp+1);
}
