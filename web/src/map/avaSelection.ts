export interface AVAHit {id:string;name:string;within:string[];broad?:boolean}
/**
 * A click inside a leaf selects that leaf. Containing parents are not offered
 * beside it; open a parent from its label, or by clicking where no leaf is drawn.
 * Partially overlapping leaves stay as choices. Where the click hits only parents,
 * a contained ancestor is dropped and a partial overlap remains a choice.
 */
export function specificAVAs(hits: AVAHit[]): AVAHit[] {
 const unique = [...new Map(hits.map(h=>[h.id,h])).values()];
 const leaves = unique.filter(h => h.broad !== true);
 const pool = leaves.length ? leaves : unique;
 return pool.filter(h=>!pool.some(other=>other.id!==h.id && other.within.includes(h.name)));
}
