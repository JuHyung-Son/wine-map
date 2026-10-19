export interface AVAHit {id:string;name:string;within:string[]}
/** Contained ancestors are redundant choices; partially overlapping peers are not. */
export function specificAVAs(hits: AVAHit[]): AVAHit[] {
 const unique = [...new Map(hits.map(h=>[h.id,h])).values()];
 return unique.filter(h=>!unique.some(other=>other.id!==h.id && other.within.includes(h.name)));
}
