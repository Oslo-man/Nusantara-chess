import type { ChessCtor } from "./chess-js";
import type { ReviewTree, TreeNode } from "./tree";

const PGN_ROSTER = ["Event", "Site", "Date", "Round", "White", "Black", "Result"];
const PGN_DEFAULTS: Record<string, string> = { Event: "?", Site: "?", Date: "????.??.??", Round: "?", White: "?", Black: "?", Result: "*" };
const pgnTag = (v: unknown) => String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ");

function pgnResult(tree: ReviewTree, header: Record<string, string> | null, Chess: ChessCtor): string {
  const h = header && header.Result;
  if (h && /^(1-0|0-1|1\/2-1\/2|\*)$/.test(h)) return h;
  const g = new Chess();
  if (tree.startFen) g.load(tree.startFen);
  for (const n of tree.mainNodes.slice(1)) g.move({ from: n.from as string, to: n.to as string, promotion: n.promotion || undefined });
  if (g.in_checkmate()) return g.turn() === "w" ? "0-1" : "1-0";
  if (g.in_stalemate() || g.insufficient_material()) return "1/2-1/2";
  return "*";
}

/** Token langkah beserta variasi dalam tanda kurung (urutan sama dengan versi lama). */
function moveAtoms(tree: ReviewTree): string[] {
  const tok = (n: TreeNode, force: boolean) => (n.color === "w" ? n.num + ". " : force ? n.num + "... " : "") + n.san;
  const walk = (parent: TreeNode, force0: boolean): string[] => {
    const out: string[] = [];
    let force = force0;
    let node = parent;
    while (node.children.length) {
      const main = node.children.find((c) => c.main) || node.children[0];
      out.push(tok(main, force));
      const alts = node.children.filter((c) => c !== main);
      for (const alt of alts) {
        const v = [tok(alt, true), ...walk(alt, false)];
        v[0] = "(" + v[0];
        v[v.length - 1] += ")";
        out.push(...v);
      }
      force = alts.length > 0;
      node = main;
    }
    return out;
  };
  return walk(tree.root, true);
}

/** PGN lengkap (header, variasi, hasil), baris maksimal 80 karakter. */
export function buildPgn(tree: ReviewTree, header: Record<string, string> | null, Chess: ChessCtor): string {
  const hdr: Record<string, string> = {};
  for (const k of PGN_ROSTER) {
    const v = header && header[k] != null ? String(header[k]) : "";
    hdr[k] = v !== "" ? v : PGN_DEFAULTS[k];
  }
  hdr.Result = pgnResult(tree, header, Chess);
  if (tree.startFen) {
    hdr.SetUp = "1";
    hdr.FEN = tree.startFen;
  }
  if (header) {
    for (const k of Object.keys(header)) {
      if (PGN_ROSTER.indexOf(k) >= 0 || k === "SetUp" || k === "FEN") continue;
      if (header[k] != null && String(header[k]) !== "") hdr[k] = String(header[k]);
    }
  }
  const head = Object.keys(hdr).map((k) => `[${k} "${pgnTag(hdr[k])}"]`).join("\n");
  const atoms = moveAtoms(tree);
  atoms.push(hdr.Result);
  const lines: string[] = [];
  let line = "";
  for (const a of atoms) {
    if (line && line.length + 1 + a.length > 80) {
      lines.push(line);
      line = a;
    } else line = line ? line + " " + a : a;
  }
  if (line) lines.push(line);
  return head + "\n\n" + lines.join("\n") + "\n";
}
