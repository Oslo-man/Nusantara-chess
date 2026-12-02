import type { ChessCtor, JsMove } from "./chess-js";

export type Score = string[]; // ["cp","30"] | ["mate","3"] | ["mate"]

export interface TreeNode {
  id: number;
  parent: TreeNode | null;
  children: TreeNode[];
  /** anak yang terakhir dikunjungi (jalur yang diikuti tombol "berikutnya") */
  pref: TreeNode | null;
  main: boolean;
  ply: number;
  san: string | null;
  color: "w" | "b" | null;
  from: string | null;
  to: string | null;
  promotion: string | null;
  /** nomor langkah (1, 2, …) */
  num: number;
  /** hasil analisis mesin yang dicatat di simpul ini */
  sc?: Score | null;
  scDepth?: number;
  sc2?: Score | null;
  sc2Depth?: number;
  best?: string | null;
  sac?: boolean;
}

type MoveLike = Pick<JsMove, "san" | "color" | "from" | "to" | "promotion">;

/** Pohon langkah dengan variasi. Jalur utama = anak bertanda `main`. */
export class ReviewTree {
  root!: TreeNode;
  cur!: TreeNode;
  /** true setelah game dimuat: langkah baru tidak lagi memperpanjang jalur utama */
  locked = false;
  mainNodes: TreeNode[] = [];
  private seq = 0;
  private byId = new Map<number, TreeNode>();

  constructor(public startFen: string | null = null) {
    this.reset(startFen);
  }

  reset(startFen: string | null = this.startFen) {
    this.startFen = startFen;
    this.seq = 0;
    this.byId = new Map();
    this.root = this.make(null, null, true);
    this.cur = this.root;
    this.locked = false;
    this.refreshMain();
  }

  get(id: number): TreeNode | undefined {
    return this.byId.get(id);
  }

  get fullHistory(): string[] {
    return this.mainNodes.slice(1).map((n) => n.san as string);
  }

  private rootFullmove(): number {
    if (!this.startFen) return 1;
    const n = parseInt(String(this.startFen).trim().split(/\s+/)[5], 10);
    return n > 0 ? n : 1;
  }

  private make(parent: TreeNode | null, mv: MoveLike | null, main: boolean): TreeNode {
    const node: TreeNode = {
      id: ++this.seq, parent, children: [], pref: null, main,
      ply: parent ? parent.ply + 1 : 0,
      san: mv ? mv.san : null, color: mv ? mv.color : null, from: mv ? mv.from : null, to: mv ? mv.to : null,
      promotion: mv ? mv.promotion || null : null, num: 0
    };
    if (mv && parent) node.num = !parent.parent ? this.rootFullmove() : parent.color === "b" ? parent.num + 1 : parent.num;
    this.byId.set(node.id, node);
    return node;
  }

  refreshMain() {
    const nodes = [this.root];
    let n = this.root;
    for (;;) {
      const c = n.children.find((x) => x.main);
      if (!c) break;
      nodes.push(c);
      n = c;
    }
    this.mainNodes = nodes;
  }

  /** Bangun jalur utama dari daftar SAN (berhenti di langkah yang tak sah) dan kunci pohon. */
  buildFromSans(sans: string[], Chess: ChessCtor) {
    this.reset(this.startFen);
    const t = new Chess();
    if (this.startFen) t.load(this.startFen);
    let p = this.root;
    for (const san of sans) {
      const mv = t.move(san);
      if (!mv) break;
      const n = this.make(p, mv, true);
      p.children.push(n);
      p.pref = n;
      p = n;
    }
    this.locked = true;
    this.refreshMain();
  }

  pathTo(n: TreeNode): TreeNode[] {
    const out: TreeNode[] = [];
    for (let x: TreeNode | null = n; x; x = x.parent) out.push(x);
    return out.reverse();
  }

  defaultChild = (n: TreeNode): TreeNode | null => n.children.find((c) => c.main) || n.children[0] || null;
  nextChildOf = (n: TreeNode): TreeNode | null => (n.pref && n.children.indexOf(n.pref) >= 0 ? n.pref : this.defaultChild(n));

  /** Catat langkah pemain dari simpul aktif: pakai anak yang sama bila ada, selain itu buat (jalur utama atau variasi). */
  recordMove(made: MoveLike): TreeNode {
    const cur = this.cur;
    let child = cur.children.find((c) => c.from === made.from && c.to === made.to && (c.promotion || "") === (made.promotion || ""));
    if (!child) {
      const extendsMain = !this.locked && cur.main && !cur.children.some((c) => c.main);
      child = this.make(cur, made, extendsMain);
      cur.children.push(child);
      if (extendsMain) this.refreshMain();
    }
    cur.pref = child;
    this.cur = child;
    return child;
  }

  /** Pindah ke simpul; jalur ke sana menjadi jalur "berikutnya". */
  goTo(node: TreeNode) {
    const path = this.pathTo(node);
    for (let i = 0; i < path.length - 1; i++) path[i].pref = path[i + 1];
    this.cur = node;
  }

  /** Simpul untuk "mundur" (menjaga jalur utama sebagai default di percabangan). */
  prevTarget(): TreeNode | null {
    const cur = this.cur;
    if (!cur.parent) return null;
    const P = cur.parent;
    const d = this.defaultChild(P);
    P.pref = cur === d ? cur : d;
    return P;
  }

  endOfLine(): TreeNode {
    let n = this.cur;
    for (;;) {
      const c = this.nextChildOf(n);
      if (!c) break;
      n = c;
    }
    return n;
  }

  /** Daftar simpul yang ditampilkan: jalur ke simpul aktif + lanjutannya. */
  lineNodes(): TreeNode[] {
    const nodes = this.pathTo(this.cur).slice(1);
    for (let n = this.cur; ; ) {
      const c = this.nextChildOf(n);
      if (!c) break;
      nodes.push(c);
      n = c;
    }
    return nodes;
  }

  /** Skor mesin 4 simpul terakhir sampai `node` (terbaru dulu), atau null bila tak ada. */
  recentScores(node: TreeNode): Score[] | null {
    const path = this.pathTo(node);
    const out: Score[] = [];
    for (let k = 0; k < 4; k++) {
      const nd = path[path.length - 1 - k];
      if (!nd || !nd.sc) break;
      out.push(nd.sc);
    }
    return out.length ? out : null;
  }
}
