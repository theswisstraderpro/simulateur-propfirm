"use client";

import { useState } from "react";

type ChallengeType = "single" | "two";
type DrawdownType = "initial" | "trailing";

interface Inputs {
  winRate: number;
  rr: number;
  challengeType: ChallengeType;
  challengeFee: number;
  profitTarget1: number;
  profitTarget2: number;
  maxDD1: number;
  maxDD2: number;
  drawdownType: DrawdownType;
  accountSize: number;
  profitSplit: number;
  riskPhase1: number;
  riskPhase2: number;
}

interface RiskResult {
  passRate: number;
  tradesPerSuccess: number | null;

  // 90% de confiance (style Photon)
  attemptsFor90: number | null;
  expectedTradesToFund90: number | null;
  expectedCostToFund90: number | null;

  // Moyennes (espérance mathématique)
  expectedAttemptsAvg: number | null;
  expectedTradesToFundAvg: number | null;
  expectedCostToFundAvg: number | null;

  riskOf5Failures: number | null;
  breakEvenReturn: number | null;
}

const RISK_LEVELS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

interface PhaseResult {
  success: boolean;
  trades: number;
}

function runPhase(
  winRate: number,
  rr: number,
  riskPerTrade: number,
  profitTargetPct: number,
  maxDDPct: number,
  drawdownType: DrawdownType
): PhaseResult {
  const startEquity = 100;
  let equity = startEquity;
  let peakEquity = startEquity;

  const targetEquity = startEquity * (1 + profitTargetPct / 100);
  const maxTrades = 500;

  for (let t = 1; t <= maxTrades; t++) {
    const riskFraction = riskPerTrade / 100;
    const riskAmount = equity * riskFraction;

    // Gagnant / perdant
    if (Math.random() < winRate / 100) {
      equity += riskAmount * rr;
    } else {
      equity -= riskAmount;
    }

    if (equity > peakEquity) {
      peakEquity = equity;
    }

    const ddLimit =
      drawdownType === "initial"
        ? startEquity * (1 - maxDDPct / 100)
        : peakEquity * (1 - maxDDPct / 100);

    // Profit target atteint ?
    if (equity >= targetEquity) {
      return { success: true, trades: t };
    }

    // Drawdown max atteint ?
    if (equity <= ddLimit) {
      return { success: false, trades: t };
    }
  }

  return { success: false, trades: maxTrades };
}

function simulate(inputs: Inputs): RiskResult {
  const simulations = 2000;

  let successes = 0;
  let totalTradesAll = 0;
  let totalTradesSuccess = 0;

  for (let i = 0; i < simulations; i++) {
    let tradesThisAttempt = 0;
    let success = false;

    // Phase 1 avec riskPhase1
    const phase1 = runPhase(
      inputs.winRate,
      inputs.rr,
      inputs.riskPhase1,
      inputs.profitTarget1,
      inputs.maxDD1,
      inputs.drawdownType
    );
    tradesThisAttempt += phase1.trades;

    if (inputs.challengeType === "single") {
      success = phase1.success;
    } else {
      // Phase 2 avec riskPhase2 si phase 1 réussie
      if (phase1.success) {
        const phase2 = runPhase(
          inputs.winRate,
          inputs.rr,
          inputs.riskPhase2,
          inputs.profitTarget2,
          inputs.maxDD2,
          inputs.drawdownType
        );
        tradesThisAttempt += phase2.trades;
        success = phase2.success;
      } else {
        success = false;
      }
    }

    totalTradesAll += tradesThisAttempt;

    if (success) {
      successes++;
      totalTradesSuccess += tradesThisAttempt;
    }
  }

  const p = successes / simulations;

  if (p === 0 || !isFinite(p)) {
    return {
      passRate: 0,
      tradesPerSuccess: null,
      attemptsFor90: null,
      expectedTradesToFund90: null,
      expectedCostToFund90: null,
      expectedAttemptsAvg: null,
      expectedTradesToFundAvg: null,
      expectedCostToFundAvg: null,
      riskOf5Failures: 100,
      breakEvenReturn: null,
    };
  }

  const passRate = p * 100;
  const tradesPerSuccess =
    successes > 0 ? totalTradesSuccess / successes : null;

  // ------ Moyenne (espérance) ------
  const expectedAttemptsAvg = 1 / p;
  const expectedTradesToFundAvg =
    tradesPerSuccess !== null ? expectedAttemptsAvg * tradesPerSuccess : null;
  const expectedCostToFundAvg = expectedAttemptsAvg * inputs.challengeFee;

  // ------ 90% de confiance ------
  const attemptsFor90 = Math.ceil(
    Math.log(1 - 0.9) / Math.log(1 - p)
  );

  const expectedTradesToFund90 =
    tradesPerSuccess !== null ? attemptsFor90 * tradesPerSuccess : null;

  const expectedCostToFund90 = attemptsFor90 * inputs.challengeFee;

  const riskOf5Failures = Math.pow(1 - p, attemptsFor90) * 100;

  const fundedShare = inputs.accountSize * (inputs.profitSplit / 100);
  const breakEvenReturn =
    fundedShare > 0 ? (expectedCostToFund90 / fundedShare) * 100 : null;

  return {
    passRate,
    tradesPerSuccess,
    attemptsFor90,
    expectedTradesToFund90,
    expectedCostToFund90,
    expectedAttemptsAvg,
    expectedTradesToFundAvg,
    expectedCostToFundAvg,
    riskOf5Failures,
    breakEvenReturn,
  };
}

// Petit composant tooltip pour les explications
function InfoTooltip({ text }: { text: string }) {
  return (
    <div className="relative inline-block group ml-1">
      <span className="text-slate-500 hover:text-blue-400 cursor-pointer text-xs border border-slate-600 rounded-full px-[6px] py-[1px]">
        i
      </span>
      <div className="absolute left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block w-56 text-xs bg-slate-900 border border-slate-700 p-3 rounded-xl shadow-xl z-20">
        {text}
      </div>
    </div>
  );
}

export default function Home() {
  const [inputs, setInputs] = useState<Inputs>({
    winRate: 40,
    rr: 2,
    challengeType: "two",
    challengeFee: 500,
    profitTarget1: 10,
    profitTarget2: 5,
    maxDD1: 10,
    maxDD2: 10,
    drawdownType: "initial",
    accountSize: 100000,
    profitSplit: 80,
    riskPhase1: 3,
    riskPhase2: 3,
  });

  const [result, setResult] = useState<RiskResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const handleNumberChange =
    (field: keyof Inputs) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = parseFloat(e.target.value);
      setInputs((prev) => ({
        ...prev,
        [field]: isNaN(value) ? 0 : value,
      }));
    };

  const runSimulation = () => {
    setIsRunning(true);
    setTimeout(() => {
      const res = simulate(inputs);
      setResult(res);
      setIsRunning(false);
    }, 10);
  };

  const cardNumber = (value: number | null, decimals = 0) => {
    if (value === null || !isFinite(value)) return "—";
    return value.toFixed(decimals);
  };

  return (
    <main className="flex items-center justify-center py-10 px-4">
      <div className="w-full max-w-6xl mx-auto bg-slate-900/80 border border-slate-800 rounded-3xl shadow-2xl p-8 lg:p-10">
        <header className="mb-8 flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">
              Calculateur de challenge Prop Firm
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Simule tes chances de réussir un challenge Prop Firm avec une
              approche Monte Carlo.
            </p>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)]">
          {/* PARAMÈTRES */}
          <section className="space-y-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
              Paramètres de simulation
            </h2>

            <div className="space-y-4 rounded-2xl bg-slate-950/60 border border-slate-800 p-5">
              <p className="text-xs font-semibold text-slate-400 mb-1">
                Paramètres de stratégie
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400">
                    Taux de réussite (%)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.winRate}
                    onChange={handleNumberChange("winRate")}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Ratio risque/rendement (1:X)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.rr}
                    onChange={handleNumberChange("rr")}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl bg-slate-950/60 border border-slate-800 p-5">
              <p className="text-xs font-semibold text-slate-400 mb-1">
                Paramètres du challenge
              </p>

              {/* Type + Frais */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400">
                    Type de challenge
                  </label>
                  <div className="mt-1 inline-flex rounded-xl bg-slate-900 p-1 border border-slate-700">
                    <button
                      type="button"
                      onClick={() =>
                        setInputs((p) => ({ ...p, challengeType: "single" }))
                      }
                      className={`flex-1 px-3 py-1.5 text-xs rounded-lg transition ${
                        inputs.challengeType === "single"
                          ? "bg-blue-500 text-white shadow"
                          : "text-slate-400 hover:text-slate-100"
                      }`}
                    >
                      Une phase
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInputs((p) => ({ ...p, challengeType: "two" }))
                      }
                      className={`flex-1 px-3 py-1.5 text-xs rounded-lg transition ${
                        inputs.challengeType === "two"
                          ? "bg-blue-500 text-white shadow"
                          : "text-slate-400 hover:text-slate-100"
                      }`}
                    >
                      Deux phases
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Frais du challenge ($)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.challengeFee}
                    onChange={handleNumberChange("challengeFee")}
                  />
                </div>
              </div>

              {/* Targets / DD */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400">
                    Profit target - Phase 1 (%)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.profitTarget1}
                    onChange={handleNumberChange("profitTarget1")}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Profit target - Phase 2 (%)
                  </label>
                  <input
                    type="number"
                    disabled={inputs.challengeType === "single"}
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.profitTarget2}
                    onChange={handleNumberChange("profitTarget2")}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Max drawdown - Phase 1 (%)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.maxDD1}
                    onChange={handleNumberChange("maxDD1")}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Max drawdown - Phase 2 (%)
                  </label>
                  <input
                    type="number"
                    disabled={inputs.challengeType === "single"}
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.maxDD2}
                    onChange={handleNumberChange("maxDD2")}
                  />
                </div>
              </div>

              {/* Drawdown type */}
              <div>
                <label className="text-xs text-slate-400">
                  Type de drawdown
                </label>
                <div className="mt-1 inline-flex rounded-xl bg-slate-900 p-1 border border-slate-700">
                  <button
                    type="button"
                    onClick={() =>
                      setInputs((p) => ({ ...p, drawdownType: "initial" }))
                    }
                    className={`flex-1 px-3 py-1.5 text-xs rounded-lg transition ${
                      inputs.drawdownType === "initial"
                        ? "bg-blue-500 text-white shadow"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    Initial
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInputs((p) => ({ ...p, drawdownType: "trailing" }))
                    }
                    className={`flex-1 px-3 py-1.5 text-xs rounded-lg transition ${
                      inputs.drawdownType === "trailing"
                        ? "bg-blue-500 text-white shadow"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    Trailing
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Initial : perte max depuis le solde de départ. Trailing :
                  perte max depuis le plus haut d&apos;équité.
                </p>
              </div>
            </div>

            {/* COMPTE FINANCÉ */}
            <div className="space-y-4 rounded-2xl bg-slate-950/60 border border-slate-800 p-5">
              <p className="text-xs font-semibold text-slate-400 mb-1">
                Compte financé
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400">
                    Taille du compte ($)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.accountSize}
                    onChange={handleNumberChange("accountSize")}
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">
                    Profit split (%)
                  </label>
                  <input
                    type="number"
                    className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/70 focus:border-blue-500/70"
                    value={inputs.profitSplit}
                    onChange={handleNumberChange("profitSplit")}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={runSimulation}
              disabled={isRunning}
              className="w-full mt-2 rounded-2xl bg-blue-500 hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed transition text-sm font-semibold py-3 shadow-lg shadow-blue-500/30"
            >
              {isRunning ? "Simulation en cours..." : "Lancer la simulation"}
            </button>
          </section>

          {/* RÉSULTATS */}
          <section className="space-y-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
              Résultats
            </h2>

            {/* Phase 1 / Phase 2 risk */}
            <div className="space-y-3 rounded-2xl bg-slate-950/60 border border-slate-800 p-5">
              <p className="text-xs font-semibold text-slate-400">
                Risque par trade - Phase 1
              </p>
              <div className="grid grid-cols-5 gap-2">
                {RISK_LEVELS.map((risk) => (
                  <button
                    key={`p1-${risk}`}
                    type="button"
                    onClick={() =>
                      setInputs((prev) => ({ ...prev, riskPhase1: risk }))
                    }
                    className={`text-xs rounded-xl border px-2 py-1.5 transition ${
                      inputs.riskPhase1 === risk
                        ? "bg-blue-500 border-blue-400 text-white shadow"
                        : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {risk}%
                  </button>
                ))}
              </div>

              <p className="text-xs font-semibold text-slate-400 mt-3">
                Risque par trade - Phase 2
              </p>
              <div className="grid grid-cols-5 gap-2">
                {RISK_LEVELS.map((risk) => (
                  <button
                    key={`p2-${risk}`}
                    type="button"
                    onClick={() =>
                      setInputs((prev) => ({ ...prev, riskPhase2: risk }))
                    }
                    className={`text-xs rounded-xl border px-2 py-1.5 transition ${
                      inputs.riskPhase2 === risk
                        ? "bg-blue-500 border-blue-400 text-white shadow"
                        : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {risk}%
                  </button>
                ))}
              </div>

              <p className="text-[10px] text-slate-500">
                La simulation utilise le risque sélectionné pour chaque phase.
                En mode une phase, seule la Phase 1 est utilisée.
              </p>
            </div>

            {/* Cartes */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Taux de réussite
                  <InfoTooltip text="Pour 100 challenges joués avec ta stratégie, combien tu en réussis en moyenne. 52% = tu réussis environ 1 challenge sur 2." />
                </p>
                <p className="text-2xl font-semibold">
                  {result ? cardNumber(result.passRate, 0) : "—"}%
                </p>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Trades par challenge réussi
                  <InfoTooltip text="Quand tu réussis un challenge, combien de trades il te faut en moyenne pour atteindre les objectifs." />
                </p>
                <p className="text-2xl font-semibold">
                  {result ? cardNumber(result.tradesPerSuccess, 0) : "—"}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Nombre de challenges à prévoir (90% confiance)
                  <InfoTooltip text="Le nombre de challenges qu’il faut prévoir pour avoir environ 90% de chances d’en réussir au moins un. C’est ton budget 'sécurisé'." />
                </p>
                <p className="text-2xl font-semibold">
                  {result ? cardNumber(result.attemptsFor90, 0) : "—"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Moyenne&nbsp;:{" "}
                  {result ? cardNumber(result.expectedAttemptsAvg, 2) : "—"}{" "}
                  tentatives.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Trades totaux jusqu&apos;au financement (90%)
                  <InfoTooltip text="Nombre total de trades que tu vas probablement faire sur tous les challenges cumulés, jusqu’à obtenir un financement, avec 90% de chances que ça suffise." />
                </p>
                <p className="text-2xl font-semibold">
                  {result
                    ? cardNumber(result.expectedTradesToFund90, 0)
                    : "—"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Moyenne&nbsp;:{" "}
                  {result
                    ? cardNumber(result.expectedTradesToFundAvg, 0)
                    : "—"}{" "}
                  trades.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Coût total pour être financé (90%)
                  <InfoTooltip text="Montant total à prévoir pour être financé avec 90% de chances. Calculé comme : nombre de challenges (90%) × frais du challenge." />
                </p>
                <p className="text-2xl font-semibold">
                  $
                  {result
                    ? cardNumber(result.expectedCostToFund90 ?? null, 0)
                    : "—"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Moyenne&nbsp;: $
                  {result
                    ? cardNumber(result.expectedCostToFundAvg ?? null, 0)
                    : "—"}
                  .
                </p>
              </div>

              <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
                <p className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                  Risque de 5 échecs consécutifs ou plus
                  <InfoTooltip text="Probabilité de rater 5 challenges d’affilée. Même avec une bonne stratégie, de longues séries négatives peuvent arriver." />
                </p>
                <p className="text-2xl font-semibold">
                  {result ? cardNumber(result.riskOf5Failures, 0) : "—"}%
                </p>
              </div>
            </div>

            {/* Analyse du point mort */}
            <div className="rounded-2xl bg-slate-950/60 border border-blue-500/60 p-5">
              <p className="text-xs font-semibold text-blue-400 mb-1">
                Analyse du point mort
              </p>
              <p className="text-sm text-slate-200">
                {result && result.breakEvenReturn !== null ? (
                  <>
                    Pour être prudent (≈90% de chances que cela suffise), tu
                    dois réaliser environ{" "}
                    <span className="font-semibold">
                      {cardNumber(result.breakEvenReturn, 2)}%
                    </span>{" "}
                    de rendement sur ton compte financé de $
                    {inputs.accountSize.toLocaleString("en-US")} avec{" "}
                    {inputs.profitSplit}% de profit split pour couvrir les coûts
                    de challenge.{" "}
                    {result.expectedCostToFundAvg !== null && (
                      <>
                        En moyenne, le coût attendu serait plutôt de $
                        {cardNumber(result.expectedCostToFundAvg, 0)}.
                      </>
                    )}
                  </>
                ) : (
                  "Lance une simulation pour obtenir ton point mort (break-even)."
                )}
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

