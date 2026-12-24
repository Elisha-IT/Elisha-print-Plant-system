import React from "react";

const DOC_META = {
  GRN: {
    title: "GOODS RECEIVING NOTE",
    subtitle: "Authorized Goods Received / Return Note",
    docLabel: "GRN NO",
  },
  GI: {
    title: "GOODS ISSUING NOTE",
    subtitle: "Authorized Production Material Issue Note (GI)",
    docLabel: "DOC NO",
  },
  SUPPLIER_RETURN: {
    title: "SUPPLIER RETURN NOTE",
    subtitle: "Authorized Supplier Damage / Rejection Return Note",
    docLabel: "DOC NO",
  },
  SALES_INVOICE: {
    title: "SALES INVOICE",
    subtitle: "Tax / Commercial Sales Invoice & FG Dispatch Note",
    docLabel: "INVOICE NO",
  },
  PO: {
    title: "PURCHASE ORDER",
    subtitle: "Authorized Purchase Order",
    docLabel: "PO NO",
  },
  SO: {
    title: "SALES ORDER",
    subtitle: "Authorized Customer Sales Order",
    docLabel: "SO NO",
  },
};

const PrintDocHeader = ({
  docType = "GRN",
  companyName = "ELISHA CLOTHING PVT LTD",
  docNo = "",
  date = "",
  refLabel = "REF",
  refValue = "",
  extraMeta = [],
  statusBadge = "",
}) => {
  const meta = DOC_META[docType] || DOC_META.GRN;

  return (
    <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-900">
          {meta.title}
        </div>
        <h2 className="text-xl font-bold uppercase tracking-wide text-slate-900 mt-0.5">
          {companyName}
        </h2>
        <p className="text-xs text-slate-500 mt-1">{meta.subtitle}</p>
      </div>

      <div className="text-right text-xs space-y-1 text-slate-800">
        {docNo && (
          <div>
            {meta.docLabel}:{" "}
            <strong className="font-mono text-slate-950">{docNo}</strong>
          </div>
        )}
        {date && (
          <div>
            DATE: <strong>{date}</strong>
          </div>
        )}
        {refValue && (
          <div>
            {refLabel}: <strong>{refValue}</strong>
          </div>
        )}
        {extraMeta.map((item, idx) => (
          <div key={idx}>
            {item.label}: <strong>{item.value}</strong>
          </div>
        ))}
        {statusBadge && (
          <div className="text-[11px] font-bold text-emerald-700 uppercase">
            {statusBadge}
          </div>
        )}
      </div>
    </div>
  );
};

export default PrintDocHeader;