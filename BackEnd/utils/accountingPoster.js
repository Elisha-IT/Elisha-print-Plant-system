const ChartOfAccount = require("../models/ChartOfAccount");
const JournalEntry = require("../models/JournalEntry");
const AuditLog = require("../models/AuditLog");

const generateJournalNo = async (prefix = "JRN") => {
  const dateStr = new Date().toISOString().split("T")[0].replace(/-/g, "").slice(2);
  const fullPrefix = `${prefix}-${dateStr}-`;
  const last = await JournalEntry.findOne({
    journalNo: { $regex: `^${fullPrefix}` },
  })
    .sort({ journalNo: -1 })
    .lean();

  let seq = 1;
  if (last?.journalNo) {
    const num = parseInt(last.journalNo.split("-")[2], 10);
    if (!Number.isNaN(num)) seq = num + 1;
  }
  return `${fullPrefix}${String(seq).padStart(4, "0")}`;
};

const writeAuditLog = async ({
  module,
  action,
  entityType,
  entityId = "",
  refNo = "",
  actor = "ADMIN",
  summary = "",
  before = null,
  after = null,
}) => {
  await AuditLog.create({
    module,
    action,
    entityType,
    entityId: String(entityId || ""),
    refNo,
    actor,
    summary,
    before,
    after,
  });
};

const getControlAccount = async (controlKey) => {
  const acc = await ChartOfAccount.findOne({ controlKey, isActive: true }).lean();
  if (!acc) {
    throw new Error(`Missing Chart of Account control mapping for: ${controlKey}`);
  }
  return acc;
};

const postJournal = async ({
  journalType = "GJ",
  postingDate,
  sourceType,
  sourceId = null,
  sourceRefNo = "",
  eventKey = null,
  narration = "",
  lines = [],
  isAutoPosted = true,
  createdBy = "ADMIN",
}) => {
  if (eventKey) {
    const existing = await JournalEntry.findOne({ eventKey });
    if (existing) return existing;
  }

  const totalDebit = Number(
    lines.reduce((s, l) => s + Number(l.debit || 0), 0).toFixed(2),
  );
  const totalCredit = Number(
    lines.reduce((s, l) => s + Number(l.credit || 0), 0).toFixed(2),
  );

  if (lines.length < 2 || Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(
      `Journal entry is not balanced (Debit: ${totalDebit}, Credit: ${totalCredit})`,
    );
  }

  const journalNo = await generateJournalNo(journalType);
  const entry = await JournalEntry.create({
    journalNo,
    journalType,
    postingDate: postingDate || new Date().toISOString().split("T")[0],
    sourceType,
    sourceId,
    sourceRefNo,
    eventKey: eventKey || undefined,
    narration,
    lines,
    totalDebit,
    totalCredit,
    status: "POSTED",
    isAutoPosted,
    createdBy,
  });

  await writeAuditLog({
    module: "ACCOUNTS",
    action: "POST",
    entityType: "JournalEntry",
    entityId: entry._id,
    refNo: entry.journalNo,
    actor: createdBy,
    summary: `${sourceType} ${sourceRefNo} auto-posted (${totalDebit})`,
    after: { journalNo: entry.journalNo, totalDebit, totalCredit },
  });

  return entry;
};

module.exports = {
  generateJournalNo,
  writeAuditLog,
  getControlAccount,
  postJournal,
};