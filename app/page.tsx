"use client";

import { useMemo, useState } from "react";

type Token = "USDC" | "SOL";
type NoteStatus = "active" | "spent";

type GiftNote = {
  id: string;
  token: Token;
  amount: number;
  balance: number;
  secret: string;
  commitment: string;
  nullifierHash: string;
  status: NoteStatus;
  origin: "deposit" | "change";
};

const initialNote: GiftNote = {
  id: "NOTE-7A91",
  token: "USDC",
  amount: 100,
  balance: 100,
  secret: "agcp_secret_demo_9f21c7a4",
  commitment: "0x8b74...e19d",
  nullifierHash: "0xf19a...72bd",
  status: "active",
  origin: "deposit",
};

const denominations = [10000, 1000, 100, 50, 20, 10, 5, 1];

function randomHex(bytes = 16) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createSecret() {
  return `agcp_secret_${randomHex(16)}`;
}

function hashPreview(input: string) {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index);
    hash |= 0;
  }

  const hex = Math.abs(hash).toString(16).padStart(8, "0");
  return `0x${hex.slice(0, 4)}...${hex.slice(-4)}`;
}

function createNote({
  amount,
  token,
  origin,
}: {
  amount: number;
  token: Token;
  origin: GiftNote["origin"];
}): GiftNote {
  const secret = createSecret();
  return {
    id: `NOTE-${randomHex(2).toUpperCase()}`,
    token,
    amount,
    balance: amount,
    secret,
    commitment: hashPreview(`${secret}:${amount}:${token}:commitment`),
    nullifierHash: hashPreview(`${secret}:nullifier`),
    status: "active",
    origin,
  };
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: "cyan" | "violet" | "emerald";
}) {
  const accentClass = {
    cyan: "text-cyan-200 shadow-cyan-500/20",
    violet: "text-violet-200 shadow-violet-500/20",
    emerald: "text-emerald-200 shadow-emerald-500/20",
  }[accent];

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur">
      <div className="absolute inset-x-6 top-0 h-px bg-linear-to-r from-transparent via-white/70 to-transparent" />
      <p className={`text-3xl font-black tracking-tight ${accentClass}`}>
        {value}
      </p>
      <p className="mt-2 text-sm text-slate-400">{label}</p>
    </div>
  );
}

function PublicInput({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-2 break-all font-mono text-sm text-cyan-100">{value}</p>
    </div>
  );
}

export default function Home() {
  const [walletConnected, setWalletConnected] = useState(false);
  const [depositAmount, setDepositAmount] = useState("100");
  const [token, setToken] = useState<Token>("USDC");
  const [notes, setNotes] = useState<GiftNote[]>([initialNote]);
  const [selectedNoteId, setSelectedNoteId] = useState(initialNote.id);
  const [localSecret, setLocalSecret] = useState(initialNote.secret);
  const [payAmount, setPayAmount] = useState("23");
  const [merchant, setMerchant] = useState("Merchant_8xQ2");
  const [relayerMode, setRelayerMode] = useState(true);
  const [changeCommitment, setChangeCommitment] = useState("0x----...----");
  const [notice, setNotice] = useState(
    "secret 只作为本地 witness 使用，链上不会提交 secret。",
  );
  const [activity, setActivity] = useState([
    "root registered: 0x34af...92dc",
    "nullifier set online",
    "privacy pool accepts fixed denomination notes",
  ]);

  const selectedNote = useMemo(
    () => notes.find((note) => note.id === selectedNoteId) ?? notes[0],
    [notes, selectedNoteId],
  );

  const activeNotes = notes.filter((note) => note.status === "active");
  const totalActiveBalance = activeNotes.reduce((sum, note) => sum + note.balance, 0);
  const matchingNote = notes.find(
    (note) => note.secret === localSecret && note.status === "active",
  );
  const numericPayAmount = Number(payAmount) || 0;
  const previewChange =
    matchingNote && numericPayAmount > 0
      ? Math.max(matchingNote.balance - numericPayAmount, 0)
      : 0;

  function connectWallet() {
    setWalletConnected((connected) => !connected);
    setNotice(
      walletConnected
        ? "钱包已断开。已有 note 仍保留在本地演示状态中。"
        : "钱包已连接。现在可以 deposit 到 Vault 并插入 commitment。",
    );
  }

  function mintNote() {
    if (!walletConnected) {
      setNotice("请先连接钱包，再发起 deposit 交易。");
      return;
    }

    const amount = Number(depositAmount);
    if (!amount || amount <= 0) {
      setNotice("请输入有效金额。");
      return;
    }

    const nextNote = createNote({ amount, token, origin: "deposit" });
    setNotes((current) => [nextNote, ...current]);
    setSelectedNoteId(nextNote.id);
    setLocalSecret(nextNote.secret);
    setChangeCommitment("0x----...----");
    setActivity((items) => [
      `deposit ${amount} ${token} -> leaf ${nextNote.commitment}`,
      `secret generated locally for ${nextNote.id}`,
      ...items,
    ]);
    setNotice("已生成新 note：commitment 上链，secret 只在本地或链下转赠。");
  }

  function copySecret() {
    if (!selectedNote) {
      return;
    }

    void navigator.clipboard?.writeText(
      `agcp://claim?secret=${selectedNote.secret}&amount=${selectedNote.balance}&token=${selectedNote.token}`,
    );
    setActivity((items) => [
      `off-chain handoff created for ${selectedNote.id}`,
      ...items,
    ]);
    setNotice("转赠 payload 已复制。该动作不上链，不改变 NFT owner。");
  }

  function spendWithProof() {
    const note = notes.find(
      (candidate) => candidate.secret === localSecret && candidate.status === "active",
    );
    const amount = Number(payAmount);

    if (!note) {
      setNotice("本地 witness 不匹配任何 active commitment，无法生成 proof。");
      return;
    }

    if (!amount || amount <= 0) {
      setNotice("请输入有效支付金额。");
      return;
    }

    if (amount > note.balance) {
      setNotice("支付金额超过 note 余额，proof 约束不成立。");
      return;
    }

    const changeAmount = note.balance - amount;
    const changeNote =
      changeAmount > 0
        ? createNote({ amount: changeAmount, token: note.token, origin: "change" })
        : null;

    setNotes((current) => {
      const spent = current.map((candidate) =>
        candidate.id === note.id
          ? { ...candidate, balance: 0, status: "spent" as const }
          : candidate,
      );
      return changeNote ? [changeNote, ...spent] : spent;
    });

    if (changeNote) {
      setSelectedNoteId(changeNote.id);
      setLocalSecret(changeNote.secret);
      setChangeCommitment(changeNote.commitment);
    } else {
      setChangeCommitment("none");
    }

    setActivity((items) => [
      `proof verified -> pay ${amount} ${note.token} to ${merchant}`,
      `nullifier marked: ${note.nullifierHash}`,
      changeNote
        ? `change commitment inserted: ${changeNote.commitment}`
        : "no change output",
      ...items,
    ]);
    setNotice(
      changeNote
        ? "支付成功：旧 note 已 nullify，找零已生成新的 changeCommitment。"
        : "支付成功：旧 note 已 nullify，无找零。",
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#020617] text-slate-100">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(34,211,238,0.2),transparent_30%),radial-gradient(circle_at_85%_18%,rgba(167,139,250,0.22),transparent_28%),radial-gradient(circle_at_50%_86%,rgba(16,185,129,0.14),transparent_34%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-size-[70px_70px] mask-[linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="absolute left-1/2 top-28 h-96 w-96 -translate-x-1/2 rounded-full border border-cyan-300/20 shadow-[0_0_140px_rgba(34,211,238,0.26)]" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1560px] flex-col gap-6 px-4 py-5 lg:px-8">
        <header className="relative overflow-hidden rounded-[2.25rem] border border-white/10 bg-slate-950/72 p-6 shadow-2xl shadow-cyan-950/30 backdrop-blur-xl">
          <div className="absolute inset-x-10 top-0 h-px bg-linear-to-r from-transparent via-cyan-300 to-transparent" />
          <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="max-w-4xl">
              <p className="text-xs font-semibold uppercase tracking-[0.36em] text-cyan-200">
                Anonymous Gift Card Protocol
              </p>
              <h1 className="mt-3 text-4xl font-black tracking-tighter text-white md:text-6xl">
                ZK Gift Card Dapp
              </h1>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400 md:text-base">
                链下传递 secret，链上只验证 proof。所有权来自本地 witness，
                公共输入仅包含 root、nullifierHash、payAmount、merchant 和
                changeCommitment。
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:w-[420px]">
              <div className="rounded-3xl border border-emerald-300/20 bg-emerald-300/10 p-4 text-sm text-emerald-100">
                <p className="text-xs uppercase tracking-[0.2em] text-emerald-300/70">
                  Network
                </p>
                <p className="mt-2 font-semibold">Solana Devnet · Root synced</p>
              </div>
              <button
                type="button"
                onClick={connectWallet}
                className="rounded-3xl bg-cyan-300 p-4 text-left text-sm font-black text-slate-950 shadow-[0_0_34px_rgba(34,211,238,0.36)] transition hover:-translate-y-0.5 hover:bg-cyan-200"
              >
                {walletConnected ? "7xA2...9QpF" : "Connect Wallet"}
                <span className="mt-1 block text-xs font-semibold opacity-70">
                  {walletConnected ? "ready to deposit" : "required for issuer"}
                </span>
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-6 xl:grid-cols-[290px_minmax(0,1fr)_390px]">
          <aside className="space-y-5 xl:sticky xl:top-5 xl:self-start">
            <section className="rounded-4xl border border-white/10 bg-white/5 p-5 shadow-2xl shadow-black/20 backdrop-blur-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">
                Protocol Invariants
              </p>
              <div className="mt-5 space-y-3">
                {[
                  "secret never submitted",
                  "ownership = witness",
                  "nullifier prevents double spend",
                  "change becomes a new commitment",
                ].map((item) => (
                  <div
                    key={item}
                    className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-slate-300"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-4xl border border-white/10 bg-slate-950/75 p-5 shadow-2xl shadow-violet-950/20 backdrop-blur-xl">
              <p className="text-sm font-semibold text-white">Fixed Pools</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {denominations.map((value) => (
                  <div
                    key={value}
                    className="rounded-2xl border border-white/10 bg-white/4 px-3 py-2 text-center text-sm text-slate-300"
                  >
                    {value}
                  </div>
                ))}
              </div>
            </section>
          </aside>

          <div className="space-y-6">
            <section className="grid gap-4 md:grid-cols-3">
              <StatCard
                label="active private balance"
                value={`${totalActiveBalance} ${token}`}
                accent="cyan"
              />
              <StatCard
                label="active commitments"
                value={String(activeNotes.length)}
                accent="emerald"
              />
              <StatCard label="secret on-chain" value="0" accent="violet" />
            </section>

            <section className="relative space-y-6 pl-0 md:pl-10">
              <div className="absolute left-4 top-10 hidden h-[calc(100%-5rem)] w-px bg-linear-to-b from-cyan-300 via-violet-300 to-emerald-300 md:block" />

              <article className="relative rounded-4xl border border-cyan-300/20 bg-slate-950/82 p-5 shadow-2xl shadow-cyan-950/30 backdrop-blur-xl md:p-7">
                <div className="absolute -left-13 top-8 hidden size-12 place-items-center rounded-2xl bg-cyan-300 text-lg font-black text-slate-950 shadow-[0_0_40px_rgba(34,211,238,0.55)] md:grid">
                  1
                </div>
                <div className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-cyan-300/80 to-transparent" />
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.24em] text-cyan-200">
                      Deposit Note
                    </p>
                    <h2 className="mt-2 text-3xl font-black tracking-tight text-white">
                      充值到 Vault，插入 commitment
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      前端本地生成 secret，计算 commitment =
                      hash(secret, amount, token)。链上只保存 commitment leaf 和
                      root。
                    </p>
                  </div>
                  <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-xs text-cyan-100">
                    secret stays local
                  </span>
                </div>

                <div className="mt-7 grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
                  <label className="grid gap-2 text-sm text-slate-300">
                    Amount
                    <input
                      value={depositAmount}
                      onChange={(event) => setDepositAmount(event.target.value)}
                      className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-cyan-300"
                      inputMode="decimal"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-slate-300">
                    Token
                    <select
                      value={token}
                      onChange={(event) => setToken(event.target.value as Token)}
                      className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-cyan-300"
                    >
                      <option>USDC</option>
                      <option>SOL</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={mintNote}
                    className="self-end rounded-2xl bg-cyan-300 px-7 py-4 font-black text-slate-950 shadow-[0_0_32px_rgba(34,211,238,0.36)] transition hover:-translate-y-0.5 hover:bg-cyan-200"
                  >
                    Deposit & Mint UI Card
                  </button>
                </div>
              </article>

              <article className="group relative overflow-hidden rounded-4xl border border-violet-300/20 bg-slate-950/82 p-5 shadow-2xl shadow-violet-950/30 backdrop-blur-xl md:p-7">
                <div className="absolute -left-13 top-8 hidden size-12 place-items-center rounded-2xl bg-violet-300 text-lg font-black text-slate-950 shadow-[0_0_40px_rgba(196,181,253,0.48)] md:grid">
                  2
                </div>
                <div className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-violet-300/80 to-transparent" />
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.24em] text-violet-200">
                      Off-chain Handoff
                    </p>
                    <h2 className="mt-2 text-3xl font-black tracking-tight">
                      转赠的是 secret，不是链上 owner
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      NFT 在这里是礼品卡 UI 容器；真正可消费权由 secret holder
                      持有。复制 payload 后可用 QR、加密链接或 NFC 传递。
                    </p>

                    <div className="mt-7 space-y-3">
                      <PublicInput label="private secret / local witness" value={selectedNote?.secret ?? "-"} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <PublicInput
                          label="commitment leaf"
                          value={selectedNote?.commitment ?? "-"}
                        />
                        <PublicInput
                          label="nullifier hash"
                          value={selectedNote?.nullifierHash ?? "-"}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={copySecret}
                        className="w-full rounded-2xl border border-violet-300/30 px-5 py-4 font-semibold text-violet-100 transition hover:-translate-y-0.5 hover:bg-violet-300/10"
                      >
                        Copy Encrypted Handoff Payload
                      </button>
                    </div>
                  </div>

                  {selectedNote ? (
                    <div className="perspective-distant">
                      <div className="relative rounded-[1.75rem] bg-linear-to-br from-cyan-300 via-violet-300 to-fuchsia-300 p-5 text-slate-950 shadow-[0_28px_90px_rgba(124,58,237,0.42)] transition duration-500 transform-[rotateX(8deg)_rotateY(-12deg)] group-hover:transform-[rotateX(0deg)_rotateY(0deg)]">
                        <div className="absolute -inset-1 -z-10 rounded-4xl bg-cyan-300/30 blur-2xl" />
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-semibold uppercase tracking-[0.18em]">
                              UI Gift Card
                            </p>
                            <h3 className="mt-2 text-3xl font-black">
                              {selectedNote.id}
                            </h3>
                          </div>
                          <span className="rounded-full bg-white/55 px-3 py-1 text-sm font-bold">
                            {selectedNote.origin}
                          </span>
                        </div>
                        <div className="mt-12 flex items-end justify-between">
                          <div>
                            <p className="text-sm font-semibold">Private Balance</p>
                            <p className="text-6xl font-black tracking-tighter">
                              {selectedNote.balance}
                            </p>
                          </div>
                          <p className="text-xl font-black">{selectedNote.token}</p>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </article>

              <article className="relative rounded-4xl border border-emerald-300/20 bg-slate-950/82 p-5 shadow-2xl shadow-emerald-950/25 backdrop-blur-xl md:p-7">
                <div className="absolute -left-13 top-8 hidden size-12 place-items-center rounded-2xl bg-emerald-300 text-lg font-black text-slate-950 shadow-[0_0_40px_rgba(110,231,183,0.48)] md:grid">
                  3
                </div>
                <div className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-emerald-300/80 to-transparent" />
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-200">
                      ZK Spend + Change
                    </p>
                    <h2 className="mt-2 text-3xl font-black tracking-tight">
                      本地生成 proof，链上验证公共输入
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      proof 证明知道 secret、commitment 在有效 root 中、payAmount
                      不超过余额，并满足 amount = payAmount + changeAmount。
                    </p>
                  </div>
                  <label className="flex items-center gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
                    <input
                      type="checkbox"
                      checked={relayerMode}
                      onChange={(event) => setRelayerMode(event.target.checked)}
                      className="accent-emerald-300"
                    />
                    relayer / merchant submits tx
                  </label>
                </div>

                <div className="mt-7 grid gap-4 lg:grid-cols-[1.25fr_0.55fr_0.8fr]">
                  <input
                    value={localSecret}
                    onChange={(event) => setLocalSecret(event.target.value)}
                    className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 font-mono text-sm text-white outline-none transition focus:border-emerald-300"
                    placeholder="local secret witness"
                  />
                  <input
                    value={payAmount}
                    onChange={(event) => setPayAmount(event.target.value)}
                    className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-emerald-300"
                    placeholder="pay amount"
                    inputMode="decimal"
                  />
                  <input
                    value={merchant}
                    onChange={(event) => setMerchant(event.target.value)}
                    className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none transition focus:border-emerald-300"
                    placeholder="merchant address"
                  />
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <PublicInput label="root" value="0x34af...92dc" />
                  <PublicInput
                    label="nullifierHash"
                    value={matchingNote?.nullifierHash ?? "unmatched witness"}
                  />
                  <PublicInput label="payAmount" value={`${payAmount || "0"}`} />
                  <PublicInput
                    label="changeCommitment"
                    value={
                      previewChange > 0
                        ? `preview: hash(changeSecret, ${previewChange}, token)`
                        : changeCommitment
                    }
                  />
                </div>

                <button
                  type="button"
                  onClick={spendWithProof}
                  className="mt-5 w-full rounded-2xl bg-emerald-300 px-6 py-4 font-black text-slate-950 shadow-[0_0_32px_rgba(16,185,129,0.32)] transition hover:-translate-y-0.5 hover:bg-emerald-200"
                >
                  Generate ZK Proof & Spend
                </button>
              </article>
            </section>
          </div>

          <aside className="space-y-5 xl:sticky xl:top-5 xl:self-start">
            <section className="overflow-hidden rounded-4xl border border-white/10 bg-white/5 p-5 shadow-2xl shadow-black/25 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Private Notes</h2>
                <span className="text-sm text-slate-500">{notes.length} notes</span>
              </div>
              <div className="mt-5 space-y-3">
                {notes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => {
                      setSelectedNoteId(note.id);
                      setLocalSecret(note.secret);
                    }}
                    className={`w-full rounded-3xl border p-4 text-left transition duration-300 hover:-translate-y-0.5 ${
                      selectedNoteId === note.id
                        ? "border-cyan-300 bg-cyan-300/10 shadow-[0_0_28px_rgba(34,211,238,0.2)]"
                        : "border-white/10 bg-slate-950/60 hover:bg-white/8"
                    } ${note.status === "spent" ? "opacity-45" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{note.id}</p>
                        <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
                          {note.origin} · {note.status}
                        </p>
                      </div>
                      <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">
                        {note.commitment}
                      </span>
                    </div>
                    <div className="mt-4 flex items-end justify-between">
                      <p className="text-3xl font-black tracking-tight">
                        {note.balance}
                      </p>
                      <p className="text-sm text-cyan-200">{note.token}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-4xl border border-white/10 bg-slate-950/75 p-5 shadow-2xl shadow-black/25 backdrop-blur-xl">
              <h2 className="text-lg font-bold">Proof Console</h2>
              <div className="mt-4 rounded-3xl border border-cyan-300/15 bg-cyan-300/8 p-4">
                <p className="text-sm leading-6 text-cyan-50">{notice}</p>
              </div>
              <div className="mt-4 space-y-3">
                {activity.slice(0, 6).map((item) => (
                  <div
                    key={item}
                    className="rounded-2xl border border-white/8 bg-white/3 p-3 text-sm text-slate-400"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </section>
      </div>
    </main>
  );
}
