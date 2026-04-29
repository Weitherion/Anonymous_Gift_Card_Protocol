"use client";

import { useEffect, useMemo, useState } from "react";

type Token = "USDC" | "SOL";
type CommitmentStatus = "active" | "spent";

type CommitmentRecord = {
  id: string;
  commitment: string;
  nullifierHash: string;
  secretCode: string;
  amount: number;
  token: Token;
  noteIndex: number;
  status: CommitmentStatus;
  source: "deposit" | "change";
};

const fixedAmounts = [10000, 1000, 100, 50, 20, 10, 5, 1];
const tokens: Token[] = ["USDC", "SOL"];
const demoSecretCode = "AGC-DEMO-SECRET-2026";
const heroTitle = "Gift crypto without exposing the trail.";
const protocolSignals = [
  ["ZK proof", "ownership without identity"],
  ["Merkle root", "verified against pool"],
  ["Nullifier", "double-spend blocked"],
];
const proofTrace = [
  "scan secretCode -> derive commitments",
  "build merkle path -> prove ownership",
  "emit nullifierHash -> hide original card",
  "split change -> mint fixed notes",
];

function randomHex(bytes = 8) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createSecretCode() {
  return `AGC-${randomHex(4).toUpperCase()}-${randomHex(4).toUpperCase()}`;
}

function hashPreview(input: string) {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index);
    hash |= 0;
  }

  const hex = Math.abs(hash).toString(16).padStart(16, "0");
  return `0x${hex}`;
}

function deriveCommitment({
  secretCode,
  amount,
  token,
  noteIndex,
}: {
  secretCode: string;
  amount: number;
  token: Token;
  noteIndex: number;
}) {
  return hashPreview(`${secretCode}:${amount}:${token}:${noteIndex}:commitment`);
}

function deriveNullifierHash(secretCode: string, noteIndex: number) {
  return hashPreview(`${secretCode}:${noteIndex}:nullifier`);
}

function splitIntoFixedAmounts(amount: number) {
  const result: number[] = [];
  let remaining = amount;

  for (const fixedAmount of fixedAmounts) {
    while (remaining >= fixedAmount) {
      result.push(fixedAmount);
      remaining -= fixedAmount;
    }
  }

  return { pieces: result, remainder: remaining };
}

function createCommitment({
  secretCode,
  amount,
  token,
  noteIndex,
  source,
}: {
  secretCode: string;
  amount: number;
  token: Token;
  noteIndex: number;
  source: CommitmentRecord["source"];
}): CommitmentRecord {
  return {
    id: `CM-${randomHex(2).toUpperCase()}`,
    commitment: deriveCommitment({ secretCode, amount, token, noteIndex }),
    nullifierHash: deriveNullifierHash(secretCode, noteIndex),
    secretCode,
    amount,
    token,
    noteIndex,
    status: "active",
    source,
  };
}

const initialChainCommitments: CommitmentRecord[] = [
  createCommitment({
    secretCode: demoSecretCode,
    amount: 100,
    token: "USDC",
    noteIndex: 0,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 20,
    token: "USDC",
    noteIndex: 1,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 50,
    token: "USDC",
    noteIndex: 2,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 50,
    token: "USDC",
    noteIndex: 3,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 1,
    token: "USDC",
    noteIndex: 4,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 1,
    token: "USDC",
    noteIndex: 5,
    source: "deposit",
  }),
  createCommitment({
    secretCode: demoSecretCode,
    amount: 1,
    token: "USDC",
    noteIndex: 6,
    source: "deposit",
  }),
  createCommitment({
    secretCode: "AGC-OTHER-SECRET",
    amount: 50,
    token: "USDC",
    noteIndex: 0,
    source: "deposit",
  }),
];

function shortValue(value: string) {
  if (value.length <= 18) {
    return value;
  }

  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

function pickBestCommitment(records: CommitmentRecord[], targetAmount: number) {
  return [...records]
    .filter((record) => record.amount >= targetAmount)
    .sort((left, right) => left.amount - right.amount)[0];
}

function groupByDenomination(records: CommitmentRecord[]) {
  const stacks = new Map<
    string,
    {
      amount: number;
      token: Token;
      records: CommitmentRecord[];
    }
  >();

  for (const record of records) {
    const key = `${record.token}:${record.amount}`;
    const stack = stacks.get(key);

    if (stack) {
      stack.records.push(record);
    } else {
      stacks.set(key, {
        amount: record.amount,
        token: record.token,
        records: [record],
      });
    }
  }

  return [...stacks.values()].sort((left, right) => right.amount - left.amount);
}

export default function Home() {
  const [walletConnected, setWalletConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [chainCommitments, setChainCommitments] = useState(initialChainCommitments);
  const [currentSecretCode, setCurrentSecretCode] = useState("");
  const [importSecretCode, setImportSecretCode] = useState(demoSecretCode);
  const [depositAmount, setDepositAmount] = useState("120");
  const [depositToken, setDepositToken] = useState<Token>("USDC");
  const [selectedCommitment, setSelectedCommitment] = useState("");
  const [spendAmount, setSpendAmount] = useState("9");
  const [receiverAddress, setReceiverAddress] = useState("");
  const [notice, setNotice] = useState("连接钱包后即可开始充值、导入 secretCode 或消费礼品卡余额。");
  const [activity, setActivity] = useState([
    "Anonymous Gift Card is ready",
    "Merkle root synced from devnet",
    "Indexer rebuilt commitments from deposit events",
  ]);
  const [typedHeroTitle, setTypedHeroTitle] = useState(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return heroTitle;
    }

    return "";
  });
  const [activeProofLine, setActiveProofLine] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const loopMs = 5000;
    const typingMs = 1900;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) % loopMs;
      const progress = Math.min(elapsed / typingMs, 1);
      const nextLength = Math.floor(progress * heroTitle.length);

      setTypedHeroTitle(heroTitle.slice(0, nextLength));
    }, 50);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveProofLine((current) => (current + 1) % proofTrace.length);
    }, 800);

    return () => window.clearInterval(timer);
  }, []);

  const visibleCommitments = useMemo(() => {
    if (!currentSecretCode) {
      return [];
    }

    return chainCommitments.filter((record) => {
      if (record.status !== "active") {
        return false;
      }

      return (
        deriveCommitment({
          secretCode: currentSecretCode,
          amount: record.amount,
          token: record.token,
          noteIndex: record.noteIndex,
        }) === record.commitment
      );
    });
  }, [chainCommitments, currentSecretCode]);

  const selectedRecord =
    visibleCommitments.find((record) => record.id === selectedCommitment) ??
    visibleCommitments[0];
  const commitmentStacks = useMemo(
    () => groupByDenomination(visibleCommitments),
    [visibleCommitments],
  );

  function connectWallet() {
    if (walletConnected) {
      setWalletConnected(false);
      setWalletAddress("");
      setCurrentSecretCode("");
      setSelectedCommitment("");
      setNotice("钱包已断开。");
      setActivity((items) => ["wallet disconnected", ...items]);
      return;
    }

    const address = `7xA2${randomHex(12)}9QpF`;
    setWalletConnected(true);
    setWalletAddress(address);
    setNotice("钱包已连接。你可以充值生成 secretCode，或导入已有 secretCode。");
    setActivity((items) => [`wallet connected: ${shortValue(address)}`, ...items]);
  }

  function deposit() {
    if (!walletConnected) {
      setNotice("请先连接钱包。");
      return;
    }

    const amount = Number(depositAmount);
    if (!amount || amount <= 0) {
      setNotice("请输入有效充值金额。");
      return;
    }

    if (!Number.isInteger(amount)) {
      setNotice("当前 demo 使用固定整数面额，请输入整数金额。");
      return;
    }

    const secretCode = currentSecretCode || createSecretCode();
    const usedIndexes = chainCommitments
      .filter((record) => record.secretCode === secretCode)
      .map((record) => record.noteIndex);
    const nextNoteIndex =
      usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 0;
    const { pieces, remainder } = splitIntoFixedAmounts(amount);

    if (remainder > 0 || pieces.length === 0) {
      setNotice("充值金额无法拆成固定面额 commitment。");
      return;
    }

    const records = pieces.map((piece, index) =>
      createCommitment({
        secretCode,
        amount: piece,
        token: depositToken,
        noteIndex: nextNoteIndex + index,
        source: "deposit",
      }),
    );

    setChainCommitments((current) => [...records, ...current]);
    setCurrentSecretCode(secretCode);
    setImportSecretCode(secretCode);
    setSelectedCommitment(pickBestCommitment(records, Number(spendAmount))?.id ?? records[0].id);
    setNotice(
      `充值成功：${amount} ${depositToken} 已拆成 ${pieces.join(
        " + ",
      )} 面额的 commitments，并绑定到同一个 secretCode。`,
    );
    setActivity((items) => [
      `recharged ${amount} ${depositToken} -> ${pieces.join(" + ")}`,
      `created ${records.length} fixed-denomination commitments`,
      `noteIndex ${nextNoteIndex}..${nextNoteIndex + records.length - 1}`,
      ...items,
    ]);
  }

  function scanSecretCode() {
    const secretCode = importSecretCode.trim();

    if (!secretCode) {
      setNotice("请输入 secretCode。");
      return;
    }

    const matches = chainCommitments.filter((record) => {
      const derived = deriveCommitment({
        secretCode,
        amount: record.amount,
        token: record.token,
        noteIndex: record.noteIndex,
      });

      return record.status === "active" && derived === record.commitment;
    });

    setCurrentSecretCode(secretCode);
    setSelectedCommitment(
      pickBestCommitment(matches, Number(spendAmount))?.id ?? matches[0]?.id ?? "",
    );
    setNotice(
      matches.length > 0
        ? `已找到 ${matches.length} 张可消费礼品卡。`
        : "没有找到这个 secretCode 对应的可消费余额。",
    );
    setActivity((items) => [
      `secretCode scan: ${matches.length} commitments found`,
      "scanned noteIndex 0..100 and fixed denominations",
      ...items,
    ]);
  }

  function copySecretCode() {
    if (!currentSecretCode) {
      setNotice("当前没有可复制的 secretCode。");
      return;
    }

    void navigator.clipboard?.writeText(currentSecretCode);
    setNotice("secretCode 已复制。把它交给朋友即可转赠礼品卡余额。");
  }

  function spend() {
    if (!selectedRecord) {
      setNotice("请先选择一张可消费礼品卡。");
      return;
    }

    const amount = Number(spendAmount);
    if (!amount || amount <= 0) {
      setNotice("请输入有效消费金额。");
      return;
    }

    if (amount > selectedRecord.amount) {
      setNotice("消费金额不能超过所选礼品卡余额。");
      return;
    }

    if (!Number.isInteger(amount)) {
      setNotice("当前 demo 使用固定整数面额，请输入整数金额。");
      return;
    }

    if (!receiverAddress.trim()) {
      setNotice("请输入接收 USDC/SOL 的地址。");
      return;
    }

    const changeAmount = selectedRecord.amount - amount;
    const currentIndexes = chainCommitments
      .filter((record) => record.secretCode === currentSecretCode)
      .map((record) => record.noteIndex);
    const nextNoteIndex =
      currentIndexes.length > 0 ? Math.max(...currentIndexes) + 1 : 0;
    const { pieces: changePieces, remainder } = splitIntoFixedAmounts(changeAmount);

    if (remainder > 0) {
      setNotice("找零金额无法拆成固定面额 commitment。");
      return;
    }

    const changeRecords = changePieces.map((piece, index) =>
      createCommitment({
        secretCode: currentSecretCode,
        amount: piece,
        token: selectedRecord.token,
        noteIndex: nextNoteIndex + index,
        source: "change",
      }),
    );

    setChainCommitments((current) => {
      const updated = current.map((record) =>
        record.id === selectedRecord.id
          ? { ...record, amount: 0, status: "spent" as const }
          : record,
      );

      return changeRecords.length > 0 ? [...changeRecords, ...updated] : updated;
    });
    setSelectedCommitment(changeRecords[0]?.id ?? "");
    setNotice(
      changeRecords.length > 0
        ? `支付完成：使用 ${selectedRecord.amount} ${selectedRecord.token} commitment 支付 ${amount}，找零 ${changePieces.join(
            " + ",
          )} ${selectedRecord.token} 已回到当前 secretCode。`
        : "支付完成，这张礼品卡已全部用完。",
    );
    setActivity((items) => [
      `paid ${amount} ${selectedRecord.token} to ${shortValue(receiverAddress)}`,
      `nullifier used ${shortValue(selectedRecord.nullifierHash)}`,
      changeRecords.length > 0
        ? `change commitments ${changePieces.join(" + ")} ${selectedRecord.token}`
        : "no change",
      ...items,
    ]);
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#020617] text-white">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_8%,rgba(34,211,238,0.23),transparent_30%),radial-gradient(circle_at_82%_16%,rgba(168,85,247,0.2),transparent_30%),radial-gradient(circle_at_50%_95%,rgba(16,185,129,0.16),transparent_34%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.075)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.075)_1px,transparent_1px)] bg-size-[76px_76px] mask-[linear-gradient(to_bottom,black,transparent_86%)]" />
        <div className="agc-orb absolute left-[8%] top-[18%] size-44 rounded-full bg-cyan-300/15 blur-3xl" />
        <div className="agc-orb agc-orb-delay absolute right-[9%] top-[34%] size-52 rounded-full bg-violet-300/15 blur-3xl" />
        <div className="agc-orb agc-orb-slow absolute bottom-[8%] left-[42%] size-56 rounded-full bg-emerald-300/10 blur-3xl" />
      </div>

      <div className="relative mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-4 sm:py-5 lg:px-8">
        <nav className="agc-glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-white/6 px-4 py-3 shadow-2xl shadow-black/20 backdrop-blur-xl sm:rounded-full sm:px-5">
          <a href="#" className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cyan-300 font-black text-slate-950 shadow-[0_0_30px_rgba(34,211,238,0.4)] sm:size-10">
              A
            </span>
            <span className="truncate text-sm font-bold tracking-tight sm:text-base">
              Anonymous Gift Card
            </span>
          </a>
          <div className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
            <a href="#app" className="transition hover:text-white">
              Dapp
            </a>
          </div>
          <button
            type="button"
            onClick={connectWallet}
            className="rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-100 sm:px-5 sm:text-sm"
          >
            {walletConnected ? shortValue(walletAddress) : "Connect Wallet"}
          </button>
        </nav>

        <section className="grid items-center gap-10 py-10 sm:py-14 lg:min-h-[640px] lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:py-20">
          <div>
            <div className="mb-5 inline-flex rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 sm:mb-6 sm:px-4 sm:text-sm">
              Private prepaid value for Solana
            </div>
            <h1
              className="relative max-w-5xl text-4xl font-black leading-[0.98] tracking-tighter text-white sm:text-5xl md:text-7xl"
              aria-label={heroTitle}
            >
              <span className="invisible block">{heroTitle}</span>
              <span className="absolute inset-x-0 top-0" aria-hidden="true">
                <span className="agc-typewriter-text">
                  {typedHeroTitle || " "}
                </span>
              </span>
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 sm:mt-7 sm:text-lg sm:leading-8">
              充值 SOL / USDC 得到一个 secretCode。金额会被拆成固定面额的
              commitments，例如 120 USDC = 100 + 20；朋友只需导入 secretCode
              即可匿名消费。
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row">
              <a
                href="#app"
                className="agc-action rounded-full bg-cyan-300 px-7 py-4 text-center font-black text-slate-950 shadow-[0_0_42px_rgba(34,211,238,0.35)] transition hover:-translate-y-0.5 hover:bg-cyan-200"
              >
                Launch Dapp
              </a>
              <a
                href="#app"
                className="rounded-full border border-white/15 px-7 py-4 text-center font-bold text-white transition hover:bg-white/10"
              >
                Try demo secretCode
              </a>
            </div>
            <div className="mt-7 grid max-w-3xl gap-3 sm:mt-8 sm:grid-cols-3">
              {protocolSignals.map(([title, description]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur"
                >
                  <p className="font-mono text-xs uppercase tracking-[0.18em] text-cyan-200">
                    {title}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-slate-400">
                    {description}
                  </p>
                </div>
              ))}
            </div>
            <div className="agc-terminal mt-5 max-w-3xl rounded-3xl border border-emerald-300/20 bg-black/45 p-3 font-mono text-[11px] text-emerald-100 shadow-2xl shadow-emerald-950/20 sm:p-4 sm:text-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <span className="text-slate-500">proof-console.agc</span>
                <span className="rounded-full bg-emerald-300/10 px-2 py-1 text-[10px] text-emerald-200">
                  live simulation
                </span>
              </div>
              <div className="space-y-2">
                {proofTrace.map((item, index) => (
                  <p
                    key={item}
                    className={`agc-proof-line ${
                      activeProofLine === index ? "agc-proof-line-active" : ""
                    }`}
                  >
                    <span className="text-cyan-200">
                      zk:{String(index + 1).padStart(2, "0")} $
                    </span>{" "}
                    {item}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 rounded-[3rem] bg-cyan-300/10 blur-3xl sm:-inset-8" />
            <div className="agc-float-card relative rounded-4xl border border-white/10 bg-white/8 p-3 shadow-2xl shadow-black/30 backdrop-blur-xl perspective-distant sm:rounded-[2.5rem] sm:p-4">
              <div className="rounded-3xl bg-slate-950/90 p-4 shadow-[0_45px_120px_rgba(0,0,0,0.45)] sm:rounded-4xl sm:p-5 sm:transform-[rotateX(6deg)_rotateY(-8deg)]">
                <div className="agc-shimmer rounded-3xl bg-linear-to-br from-cyan-200 via-violet-300 to-emerald-200 p-5 text-slate-950 sm:rounded-[1.75rem] sm:p-6">
                  <p className="text-sm font-black uppercase tracking-[0.2em]">
                    Anonymous Gift Card
                  </p>
                  <div className="mt-12 flex items-end justify-between sm:mt-16">
                    <div>
                      <p className="text-sm font-bold">Spendable balance</p>
                      <p className="text-6xl font-black tracking-tighter sm:text-7xl">223</p>
                    </div>
                    <p className="rounded-full bg-white/55 px-4 py-2 text-sm font-black">
                      USDC
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-3 sm:mt-5">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                      secretCode
                    </p>
                    <p className="mt-2 break-all font-mono text-xs text-cyan-100 sm:text-sm">
                      AGC-DEMO-SECRET-2026
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs text-slate-500">Fixed tickets</p>
                      <p className="mt-2 text-2xl font-black">7</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <p className="text-xs text-slate-500">Nullifier</p>
                      <p className="mt-2 text-2xl font-black text-emerald-200">Safe</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="app"
          className="mt-4 rounded-4xl border border-white/10 bg-slate-950/80 p-3 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-4 md:rounded-[2.5rem] md:p-6"
        >
          <div className="border-b border-white/10 pb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-200 sm:text-sm sm:tracking-[0.28em]">
                Dapp
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tighter sm:text-4xl md:text-5xl">
                Gift card wallet
              </h2>
              <p className="mt-3 max-w-3xl text-slate-400">
                充值需要钱包；消费只需要 secretCode。
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Pool root", "0x7a91...c20e"],
                  ["Leaf index", "1,248"],
                  ["Relayer", "ready"],
                  ["Circuit", "spend_v1"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                      {label}
                    </p>
                    <p className="mt-1 font-mono text-sm text-cyan-100">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-8 sm:mt-8 sm:space-y-10">
            <div className="space-y-8 sm:space-y-10">
              <section className="agc-glass-card relative overflow-hidden rounded-3xl border border-cyan-300/25 bg-cyan-300/7 p-4 shadow-2xl shadow-cyan-950/20 sm:rounded-4xl sm:p-6">
                <div className="absolute inset-x-5 top-0 h-px bg-linear-to-r from-transparent via-cyan-200/80 to-transparent sm:inset-x-8" />
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200 sm:text-sm sm:tracking-[0.25em]">
                      Recharge with wallet
                    </p>
                    <h3 className="mt-2 text-xl font-black sm:text-2xl">连接钱包充值</h3>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      发卡方需要连接钱包并发起链上充值交易；充值后生成或复用
                      secretCode，并自动拆成固定面额 commitments。
                    </p>
                  </div>
                  <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-xs font-bold text-cyan-100">
                    wallet required
                  </span>
                </div>

                <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_0.55fr_0.55fr_auto]">
                  <button
                    type="button"
                    onClick={connectWallet}
                    className="w-full rounded-2xl border border-cyan-300/30 px-5 py-3 text-left font-black text-cyan-100 transition hover:bg-cyan-300/10"
                  >
                    {walletConnected ? shortValue(walletAddress) : "Connect Wallet"}
                    <span className="block text-xs font-semibold text-slate-500">
                      {walletConnected ? "ready to recharge" : "required for recharge"}
                    </span>
                  </button>
                  <input
                    value={depositAmount}
                    onChange={(event) => setDepositAmount(event.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-cyan-300"
                    inputMode="decimal"
                    placeholder="Amount"
                  />
                  <select
                    value={depositToken}
                    onChange={(event) => setDepositToken(event.target.value as Token)}
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-cyan-300"
                  >
                    {tokens.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={deposit}
                    className="agc-action w-full rounded-2xl bg-cyan-300 px-6 py-3 font-black text-slate-950 transition hover:bg-cyan-200"
                  >
                    Recharge
                  </button>
                </div>
              </section>

              <section className="agc-glass-card relative overflow-hidden rounded-3xl border border-emerald-300/25 bg-emerald-300/7 p-4 shadow-2xl shadow-emerald-950/20 sm:rounded-4xl sm:p-6">
                <div className="absolute inset-x-5 top-0 h-px bg-linear-to-r from-transparent via-emerald-200/80 to-transparent sm:inset-x-8" />
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200 sm:text-sm sm:tracking-[0.25em]">
                      Spend with secretCode
                    </p>
                    <h3 className="mt-2 text-xl font-black sm:text-2xl">
                      不需要连接钱包，只需要 secretCode
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      收礼人导入 secretCode 后即可扫描余额，选择券包并输入金额与接收地址完成支付。
                    </p>
                  </div>
                  <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-4 py-2 text-xs font-bold text-emerald-100">
                    walletless spend
                  </span>
                </div>

                <div className="mt-5 grid gap-5 sm:mt-6 sm:gap-6 xl:grid-cols-[0.82fr_1.18fr]">
                  <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-[1fr_auto] xl:grid-cols-1">
                      <input
                        value={importSecretCode}
                        onChange={(event) => setImportSecretCode(event.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-4 font-mono text-sm text-white outline-none transition focus:border-emerald-300"
                        placeholder="Paste secretCode"
                      />
                      <button
                        type="button"
                        onClick={scanSecretCode}
                        className="agc-action w-full rounded-2xl bg-emerald-300 px-7 py-4 font-black text-slate-950 transition hover:bg-emerald-200"
                      >
                        Scan balance
                      </button>
                    </div>

                    <div className="rounded-2xl border border-emerald-300/15 bg-emerald-300/8 p-4">
                      <p className="text-sm leading-6 text-emerald-50">{notice}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {activity.slice(0, 3).map((item) => (
                          <span
                            key={item}
                            className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-400"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-3">
                      <input
                        value={spendAmount}
                        onChange={(event) => setSpendAmount(event.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-emerald-300"
                        inputMode="decimal"
                        placeholder="Amount"
                      />
                      <input
                        value={receiverAddress}
                        onChange={(event) => setReceiverAddress(event.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 font-mono text-sm text-white outline-none transition focus:border-emerald-300"
                        placeholder="Receiver address"
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={spend}
                          className="agc-action w-full rounded-2xl bg-white px-6 py-3 font-black text-slate-950 transition hover:bg-emerald-100"
                        >
                          Pay privately
                        </button>
                        <button
                          type="button"
                          onClick={copySecretCode}
                          className="w-full rounded-2xl border border-white/10 px-5 py-3 text-sm font-bold text-cyan-100 transition hover:bg-white/10"
                        >
                          Copy current code
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid min-h-72 content-start gap-3 sm:min-h-80 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                    {commitmentStacks.length === 0 ? (
                      <div className="rounded-3xl border border-dashed border-white/15 bg-white/4 p-6 text-center text-sm text-slate-400 sm:rounded-4xl sm:p-8 lg:col-span-2 xl:col-span-1 2xl:col-span-2">
                        导入 secretCode 后，这里只显示扫描出来的 Commitment 卡片。
                      </div>
                    ) : (
                      commitmentStacks.map((stack) => {
                        const representative = stack.records[0];
                        const isSelected = stack.records.some(
                          (record) => record.id === selectedRecord?.id,
                        );

                        return (
                          <button
                            key={`${stack.token}:${stack.amount}`}
                            type="button"
                            onClick={() => setSelectedCommitment(representative.id)}
                            className={`agc-voucher-card group relative min-h-48 overflow-hidden rounded-3xl border p-4 text-left shadow-2xl transition hover:-translate-y-1 sm:min-h-56 ${
                              isSelected
                                ? "border-cyan-300 bg-cyan-300/10 shadow-cyan-950/40"
                                : "border-white/10 bg-white/5.5 shadow-black/20 hover:bg-white/10"
                            }`}
                          >
                            <div className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-cyan-200/70 to-transparent" />
                            <div className="absolute -right-12 -top-12 size-32 rounded-full bg-cyan-300/15 blur-3xl transition group-hover:bg-cyan-300/25 sm:-right-14 sm:-top-14 sm:size-36" />
                            <div className="absolute bottom-3 right-3 h-24 w-28 sm:bottom-4 sm:right-4 sm:h-28 sm:w-32">
                              <div className="absolute bottom-6 right-2 h-16 w-20 rotate-[-10deg] rounded-xl border border-white/15 bg-white/10 shadow-2xl sm:bottom-7 sm:h-18 sm:w-24" />
                              <div className="absolute bottom-3 right-3 h-16 w-20 rotate-[-4deg] rounded-xl border border-cyan-200/20 bg-cyan-200/20 shadow-2xl sm:h-18 sm:w-24" />
                              <div className="agc-ticket-float absolute bottom-0 right-0 h-16 w-20 rotate-[5deg] overflow-hidden rounded-xl border border-cyan-100/40 bg-linear-to-br from-cyan-100 via-emerald-100 to-violet-200 shadow-[0_18px_50px_rgba(34,211,238,0.22)] sm:h-18 sm:w-24">
                                <div className="flex h-full flex-col justify-between p-2.5 text-slate-950">
                                  <span className="text-[9px] font-black uppercase tracking-[0.18em]">
                                    AGC
                                  </span>
                                  <span className="text-2xl font-black tracking-tighter">
                                    {stack.amount}
                                  </span>
                                </div>
                              </div>
                              <div className="absolute bottom-6 right-7 grid size-9 place-items-center rounded-full border border-white/60 bg-white/80 text-[10px] font-black text-slate-950 shadow-xl sm:bottom-7 sm:right-8 sm:size-10 sm:text-[11px]">
                                x{stack.records.length}
                              </div>
                            </div>

                            <div className="relative z-10 flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-200">
                                  Denomination bundle
                                </p>
                                <h3 className="mt-2 text-3xl font-black tracking-tighter text-white sm:text-4xl">
                                  {stack.amount}
                                </h3>
                                <p className="mt-1 text-base font-black text-cyan-200 sm:text-lg">
                                  {stack.token}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-emerald-300/10 px-2.5 py-1 text-[11px] font-bold text-emerald-100 sm:px-3 sm:text-xs">
                                spendable
                              </span>
                            </div>

                            <div className="relative z-10 mt-6 max-w-[58%] sm:mt-8 sm:max-w-[60%]">
                              <p className="text-xs leading-5 text-slate-400">
                                这一包里有 {stack.records.length} 张 {stack.amount}{" "}
                                {stack.token} 固定面额 commitment。
                              </p>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">
                                  noteIndex {representative.noteIndex}
                                </span>
                                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">
                                  total {stack.amount * stack.records.length}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>

      </div>
    </main>
  );
}
