import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  FileText,
  Printer,
  Trash2,
  Lock,
  Check,
  Save,
} from 'lucide-react';
import API from '../api/axiosInstance';

const MaterialIssuing = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('material'); // 'material' | 'invoice'

  // =========================================================================
  // TAB 1: RAW MATERIAL ISSUING (GI) STATES
  // =========================================================================
  const [issuesList, setIssuesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [productionOrders, setProductionOrders] = useState([]);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualIssueForm, setManualIssueForm] = useState({
    salesOrderId: '',
    productionOrderId: '',
    issueDate: new Date().toISOString().split('T')[0],
    items: [],
  });
  const [poBOMItems, setPoBOMItems] = useState([]);

  // =========================================================================
  // TAB 2: SALES INVOICE / FG DISPATCH (INV) STATES
  // =========================================================================
  const [invoices, setInvoices] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [finishedGoods, setFinishedGoods] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [colors, setColors] = useState([]);
  const [invSearchTerm, setInvSearchTerm] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState('All');

  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [editingInvoiceStatus, setEditingInvoiceStatus] = useState('Draft');
  const [editingInvoiceNo, setEditingInvoiceNo] = useState('');
  const [invSaving, setInvSaving] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(null);

  const currentUsername = localStorage.getItem('username') || 'ADMIN';

  const [invForm, setInvForm] = useState({
    invoiceDate: new Date().toISOString().split('T')[0],
    salesOrder: '',
    customerName: '',
    warehouse: '',
    remarks: '',
  });
  const [invItems, setInvItems] = useState([
    {
      finishedGood: '',
      itemCode: '',
      itemName: '',
      color: '',
      size: '',
      uom: 'Pcs',
      qty: 1,
      unitPrice: 0,
      totalPrice: 0,
    },
  ]);

  // =========================================================================
  // DATA FETCHING
  // =========================================================================
  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [issueRes, poRes, invRes, soRes, fgRes, whRes, colRes] =
        await Promise.all([
          API.get('/material-issues').catch(() => ({ data: [] })),
          API.get('/production-orders').catch(() => ({ data: [] })),
          API.get('/sales-invoices').catch(() => ({ data: [] })),
          API.get('/sales-orders').catch(() => ({ data: [] })),
          API.get('/finished-goods').catch(() => ({ data: [] })),
          API.get('/warehouses').catch(() => ({ data: [] })),
          API.get('/colors').catch(() => ({ data: [] })),
        ]);

      setIssuesList(Array.isArray(issueRes.data) ? issueRes.data : []);
      setProductionOrders(Array.isArray(poRes.data) ? poRes.data : []);
      setInvoices(Array.isArray(invRes.data) ? invRes.data : []);
      setSalesOrders(Array.isArray(soRes.data) ? soRes.data : []);
      setFinishedGoods(Array.isArray(fgRes.data) ? fgRes.data : []);
      setWarehouses(Array.isArray(whRes.data) ? whRes.data : []);
      setColors(Array.isArray(colRes.data) ? colRes.data : []);
    } catch (err) {
      console.error('Failed to fetch issuing/invoice data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // =========================================================================
  // TAB 1 HANDLERS (RAW MATERIAL ISSUING)
  // =========================================================================
  const handleProductionOrderChange = async (poId) => {
    const selectedPO = productionOrders.find((po) => po._id === poId);
    const soId = selectedPO?.salesOrder?._id || selectedPO?.salesOrder || '';

    setManualIssueForm((prev) => ({
      ...prev,
      productionOrderId: poId,
      salesOrderId: soId,
    }));
    if (!poId) {
      setPoBOMItems([]);
      return;
    }

    try {
      const res = await API.get(`/material-issues/production-order-bom/${poId}`);
      setPoBOMItems(res.data || []);
    } catch (err) {
      console.error('BOM load failed', err);
    }
  };

  const handleSaveManualIssue = async () => {
    try {
      const payload = {
        salesOrderId: manualIssueForm.salesOrderId,
        productionOrderId: manualIssueForm.productionOrderId,
        items: poBOMItems,
      };
      await API.post('/material-issues/manual-issue', payload);
      setIsManualModalOpen(false);
      setManualIssueForm({
        salesOrderId: '',
        productionOrderId: '',
        issueDate: new Date().toISOString().split('T')[0],
        items: [],
      });
      setPoBOMItems([]);
      fetchAllData();
    } catch (err) {
      alert('Save failed. Please check backend connection.');
    }
  };

  // =========================================================================
  // TAB 2 HANDLERS (SALES INVOICE / FG DISPATCH)
  // =========================================================================
  const openNewInvoiceModal = () => {
    setEditingInvoiceId(null);
    setEditingInvoiceStatus('Draft');
    setEditingInvoiceNo('');
    setInvForm({
      invoiceDate: new Date().toISOString().split('T')[0],
      salesOrder: '',
      customerName: '',
      warehouse: '',
      remarks: '',
    });
    setInvItems([
      {
        finishedGood: '',
        itemCode: '',
        itemName: '',
        color: '',
        size: '',
        uom: 'Pcs',
        qty: 1,
        unitPrice: 0,
        totalPrice: 0,
      },
    ]);
    setIsInvModalOpen(true);
  };

  const openExistingInvoice = (inv) => {
    if (inv.status === 'Completed') {
      setPrintInvoice(inv);
      return;
    }
    setEditingInvoiceId(inv._id);
    setEditingInvoiceStatus(inv.status || 'Draft');
    setEditingInvoiceNo(inv.invoiceNo || '');
    setInvForm({
      invoiceDate: inv.invoiceDate || new Date().toISOString().split('T')[0],
      salesOrder: inv.salesOrder?._id || inv.salesOrder || '',
      customerName: inv.customerName || '',
      warehouse: inv.warehouse?._id || inv.warehouse || '',
      remarks: inv.remarks || '',
    });
    setInvItems(
      inv.items && inv.items.length > 0
        ? inv.items.map((it) => ({
            finishedGood: it.finishedGood?._id || it.finishedGood || '',
            itemCode: it.itemCode || it.finishedGood?.itemCode || '',
            itemName: it.itemName || it.finishedGood?.itemName || '',
            color: it.color?._id || it.color || '',
            size: it.size || '',
            uom: it.uom || 'Pcs',
            qty: Number(it.qty || 0),
            unitPrice: Number(it.unitPrice || 0),
            totalPrice: Number(it.totalPrice || 0),
          }))
        : [
            {
              finishedGood: '',
              itemCode: '',
              itemName: '',
              color: '',
              size: '',
              uom: 'Pcs',
              qty: 1,
              unitPrice: 0,
              totalPrice: 0,
            },
          ],
    );
    setIsInvModalOpen(true);
  };

  const handleInvoiceSoChange = (soId) => {
    const matchedSo = salesOrders.find((s) => String(s._id) === String(soId));
    setInvForm((prev) => ({
      ...prev,
      salesOrder: soId,
      customerName: matchedSo?.buyerName || prev.customerName,
    }));
  };

  const handleInvItemChange = (index, field, value) => {
    setInvItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const updated = { ...row, [field]: value };

        if (field === 'finishedGood') {
          const fg = finishedGoods.find((f) => String(f._id) === String(value));
          if (fg) {
            updated.itemCode = fg.itemCode || fg.code || '';
            updated.itemName = fg.itemName || fg.name || '';
            updated.size = fg.size || '';
            updated.uom =
              fg.uom && typeof fg.uom === 'object'
                ? fg.uom.abbreviation || fg.uom.name || 'Pcs'
                : fg.uom || 'Pcs';
            updated.unitPrice = Number(fg.unitCost || fg.unitPrice || 0);
          }
        }

        const q = Number(updated.qty || 0);
        const p = Number(updated.unitPrice || 0);
        updated.totalPrice = q * p;
        return updated;
      }),
    );
  };

  const handleAddInvRow = () => {
    setInvItems((prev) => [
      ...prev,
      {
        finishedGood: '',
        itemCode: '',
        itemName: '',
        color: '',
        size: '',
        uom: 'Pcs',
        qty: 1,
        unitPrice: 0,
        totalPrice: 0,
      },
    ]);
  };

  const handleRemoveInvRow = (index) => {
    if (invItems.length > 1) {
      setInvItems((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const invGrandTotal = invItems.reduce(
    (sum, it) => sum + Number(it.totalPrice || 0),
    0,
  );

  const handleSaveInvoice = async (targetStatus) => {
    if (!invForm.customerName.trim()) {
      alert('Please enter a Customer Name.');
      return;
    }
    if (!invForm.warehouse) {
      alert('Please select a Finished Goods Warehouse.');
      return;
    }

    const validItems = invItems.filter((it) => it.finishedGood && Number(it.qty) > 0);
    if (targetStatus === 'Completed' && validItems.length === 0) {
      alert('Add at least one Finished Good line item before completing.');
      return;
    }

    try {
      setInvSaving(true);
      const payload = {
        invoiceId: editingInvoiceId,
        invoiceDate: invForm.invoiceDate,
        salesOrder: invForm.salesOrder || null,
        customerName: invForm.customerName.trim(),
        warehouse: invForm.warehouse,
        items: validItems,
        remarks: invForm.remarks,
        status: targetStatus,
        createdBy: currentUsername,
      };

      const res = await API.post('/sales-invoices/save', payload);
      alert(
        targetStatus === 'Completed'
          ? `Invoice ${res.data?.invoiceNo || ''} finalized and FG stock updated!`
          : `Invoice draft ${res.data?.invoiceNo || ''} saved!`,
      );
      setIsInvModalOpen(false);
      await fetchAllData();
    } catch (err) {
      console.error('Invoice save error:', err);
      alert(err.response?.data?.message || 'Failed to save sales invoice.');
    } finally {
      setInvSaving(false);
    }
  };

  const handleDeleteDraftInvoice = async (invId, invNo = '') => {
    if (
      !window.confirm(
        `Delete draft invoice ${invNo ? `(${invNo})` : ''}? This cannot be undone.`,
      )
    ) {
      return;
    }

    try {
      await API.delete(`/sales-invoices/${invId}`);
      alert('Draft invoice deleted.');
      setIsInvModalOpen(false);
      await fetchAllData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete draft invoice.');
    }
  };

  // =========================================================================
  // FILTERED LISTS
  // =========================================================================
  const filteredIssues = issuesList.filter((issue) => {
    const matchesSearch =
      (issue._id &&
        issue._id.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (issue.salesOrder?.orderRef &&
        issue.salesOrder.orderRef
          .toLowerCase()
          .includes(searchTerm.toLowerCase())) ||
      (issue.material?.materialName &&
        issue.material.materialName
          .toLowerCase()
          .includes(searchTerm.toLowerCase()));

    const formattedStatus =
      issue.status === 'PENDING_ISSUE' ? 'Draft / Pending' : 'Fully Issued';
    const matchesStatus =
      statusFilter === 'All' || formattedStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const filteredInvoices = invoices.filter((inv) => {
    const term = invSearchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      (inv.invoiceNo || '').toLowerCase().includes(term) ||
      (inv.customerName || '').toLowerCase().includes(term) ||
      (inv.salesOrder?.orderRef || '').toLowerCase().includes(term);

    const matchesStatus =
      invStatusFilter === 'All' || inv.status === invStatusFilter;

    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin text-emerald-800" size={20} />
        Loading issuing & dispatch registry...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* TOP HEADER */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {activeTab === 'material'
              ? 'Material Issuing'
              : 'Sales Invoices & FG Dispatch'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {activeTab === 'material'
              ? 'Track and manage raw materials issued from the store based on approved BOMs.'
              : 'Generate sequential sales invoices (INV-) and dispatch finished goods from warehouse stock.'}
          </p>
        </div>

        {activeTab === 'material' ? (
          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 active:bg-emerald-950 rounded-xl shadow-sm transition-all duration-200 gap-2 cursor-pointer"
          >
            <Plus size={18} />
            Issue Materials
          </button>
        ) : (
          <button
            type="button"
            onClick={openNewInvoiceModal}
            className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 active:bg-emerald-950 rounded-xl shadow-sm transition-all duration-200 gap-2 cursor-pointer"
          >
            <Plus size={18} />
            Create Sales Invoice
          </button>
        )}
      </div>

      {/* TAB BAR */}
      <div className="print:hidden flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('material')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer bg-transparent ${
            activeTab === 'material'
              ? 'border-emerald-800 text-emerald-900'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          Raw Material Issuing (GI)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('invoice')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer bg-transparent flex items-center gap-1.5 ${
            activeTab === 'invoice'
              ? 'border-emerald-800 text-emerald-900'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          <FileText size={15} /> Sales Invoice / FG Dispatch (INV)
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: RAW MATERIAL ISSUING (GI)                                  */}
      {/* ================================================================= */}
      {activeTab === 'material' && (
        <div className="print:hidden space-y-6">
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search size={18} />
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Issue ID, Material or SO..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-all"
              />
            </div>

            <div className="flex gap-2 self-start md:self-auto overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
              {['All', 'Fully Issued', 'Draft / Pending'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStatusFilter(label)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    statusFilter === label
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label === 'All' ? 'All Issues' : label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="p-4 px-6">Issue ID</th>
                    <th className="p-4 px-6">Sales Order Ref</th>
                    <th className="p-4 px-6">Material Detail</th>
                    <th className="p-4 px-6">Color Shade</th>
                    <th className="p-4 px-6 text-right">Allocated Qty</th>
                    <th className="p-4 px-6">Target Warehouse</th>
                    <th className="p-4 px-6">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredIssues.length > 0 ? (
                    filteredIssues.map((issue, idx) => {
                      const displayStatus =
                        issue.status === 'PENDING_ISSUE'
                          ? 'Draft / Pending'
                          : 'Fully Issued';

                      return (
                        <tr
                          key={issue._id || idx}
                          onClick={() =>
                            navigate(`/material-issuing/view/${issue._id}`)
                          }
                          className="hover:bg-slate-50/60 cursor-pointer transition-colors"
                        >
                          <td className="p-4 px-6 text-sm font-bold text-slate-800 uppercase">
                            {issue._id
                              ? `ISS-${issue._id.slice(-6).toUpperCase()}`
                              : `ISS-NODE-${idx}`}
                          </td>
                          <td className="p-4 px-6">
                            <span className="text-sm font-semibold text-emerald-900 bg-emerald-50/60 rounded-lg px-2.5 py-1 uppercase">
                              {issue.salesOrder?.orderRef || 'SO-UNMAPPED'}
                            </span>
                          </td>
                          <td className="p-4 px-6 text-sm text-slate-800 font-semibold">
                            {issue.material?.materialName || 'Fabric Roll'}{' '}
                            <span className="text-xs text-slate-400 font-normal">
                              ({issue.size || 'M'})
                            </span>
                          </td>
                          <td className="p-4 px-6 text-sm flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full border border-slate-200 block"
                              style={{
                                backgroundColor: issue.color?.code || '#ccc',
                              }}
                            ></span>
                            {issue.color?.name ||
                              issue.color?.colorName ||
                              'Default'}
                          </td>
                          <td className="p-4 px-6 text-sm text-right font-bold text-slate-800">
                            {(issue.issuedQty || 0).toLocaleString()}
                          </td>
                          <td className="p-4 px-6 text-sm text-slate-600 font-medium">
                            {issue.warehouse?.warehouseName || 'Main Store'}
                          </td>
                          <td className="p-4 px-6 text-sm">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                displayStatus === 'Fully Issued'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {displayStatus === 'Fully Issued' ? (
                                <CheckCircle size={12} />
                              ) : (
                                <AlertCircle size={12} />
                              )}
                              {displayStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="7"
                        className="py-16 text-center text-slate-400 italic bg-white"
                      >
                        No active material issuing records found matching
                        selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SALES INVOICE / FG DISPATCH (INV)                          */}
      {/* ================================================================= */}
      {activeTab === 'invoice' && (
        <div className="print:hidden space-y-6">
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search size={18} />
              </span>
              <input
                type="text"
                value={invSearchTerm}
                onChange={(e) => setInvSearchTerm(e.target.value)}
                placeholder="Search by Invoice No, Customer or SO..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-all"
              />
            </div>

            <div className="flex gap-2">
              {['All', 'Completed', 'Draft'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setInvStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    invStatusFilter === st
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="p-4 px-6">Invoice No</th>
                    <th className="p-4 px-6">Date</th>
                    <th className="p-4 px-6">Customer</th>
                    <th className="p-4 px-6">Sales Order</th>
                    <th className="p-4 px-6">Dispatch Warehouse</th>
                    <th className="p-4 px-6 text-right">Total Value</th>
                    <th className="p-4 px-6">Status</th>
                    <th className="p-4 px-6 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-sm">
                  {filteredInvoices.length > 0 ? (
                    filteredInvoices.map((inv) => {
                      const isDone = inv.status === 'Completed';
                      return (
                        <tr
                          key={inv._id}
                          onClick={() => openExistingInvoice(inv)}
                          className="hover:bg-slate-50/60 cursor-pointer transition-colors"
                        >
                          <td className="p-4 px-6 font-mono font-bold text-emerald-950">
                            {inv.invoiceNo}
                          </td>
                          <td className="p-4 px-6 text-slate-500">
                            {inv.invoiceDate}
                          </td>
                          <td className="p-4 px-6 font-semibold text-slate-800">
                            {inv.customerName}
                          </td>
                          <td className="p-4 px-6 text-xs text-slate-600">
                            {inv.salesOrder?.orderRef || 'Direct'}
                          </td>
                          <td className="p-4 px-6 text-slate-600">
                            {inv.warehouse?.warehouseName || 'FG Warehouse'}
                          </td>
                          <td className="p-4 px-6 text-right font-bold text-slate-900 tabular-nums">
                            LKR {Number(inv.grandTotal || 0).toLocaleString()}
                          </td>
                          <td className="p-4 px-6">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isDone
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {isDone ? (
                                <Lock size={11} />
                              ) : (
                                <AlertCircle size={12} />
                              )}
                              {inv.status}
                            </span>
                          </td>
                          <td
                            className="p-4 px-6 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isDone ? (
                              <button
                                type="button"
                                onClick={() => setPrintInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer border-none"
                              >
                                <Printer size={12} /> Print
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteDraftInvoice(
                                    inv._id,
                                    inv.invoiceNo,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                              >
                                <Trash2 size={12} /> Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="8"
                        className="py-16 text-center text-slate-400 italic"
                      >
                        No sales invoices found. Click "Create Sales Invoice" to
                        dispatch finished goods.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL MATERIAL ISSUE MODAL */}
      {isManualModalOpen && (
        <div className="print:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-bold text-slate-900">
                Manual Material Issue (Draft)
              </h2>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer bg-transparent border-none"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Issue Date *
                  </label>
                  <input
                    type="date"
                    value={manualIssueForm.issueDate}
                    onChange={(e) =>
                      setManualIssueForm({
                        ...manualIssueForm,
                        issueDate: e.target.value,
                      })
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Select Production Order *
                  </label>
                  <select
                    onChange={(e) =>
                      handleProductionOrderChange(e.target.value)
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                  >
                    <option value="">-- Choose Production Order --</option>
                    {productionOrders
                      .filter(
                        (po) =>
                          po.status === 'Completed' ||
                          (po.bomItems && po.bomItems.length > 0),
                      )
                      .map((po) => (
                        <option key={po._id} value={po._id}>
                          {po.productionOrderNo}{' '}
                          {po.salesOrder?.orderRef
                            ? `- ${po.salesOrder.orderRef}`
                            : ''}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {poBOMItems.length > 0 && (
                <div className="border border-slate-100 rounded-xl overflow-hidden mt-4">
                  <div className="bg-slate-50 px-4 py-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      BOM Items to Issue
                    </span>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-white border-b border-slate-100 text-xs font-semibold text-slate-400 sticky top-0">
                        <tr>
                          <th className="p-3 px-4">Material Detail</th>
                          <th className="p-3 px-4">Color Shade</th>
                          <th className="p-3 px-4 text-right">Required Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50 text-slate-700 font-medium bg-white">
                        {poBOMItems.map((item, i) => (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="p-3 px-4">
                              {item.materialName ||
                                item.material?.materialName}
                            </td>
                            <td className="p-3 px-4 flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-slate-200 block"
                                style={{
                                  backgroundColor:
                                    item.color?.code ||
                                    item.colorCode ||
                                    '#ccc',
                                }}
                              ></span>
                              {item.colorName ||
                                item.color?.colorName ||
                                'Default'}
                            </td>
                            <td className="p-3 px-4 text-right text-emerald-700 font-bold">
                              {Number(
                                item.requiredQty || item.qty || 0,
                              ).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-xl text-sm hover:bg-slate-200 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveManualIssue}
                  disabled={
                    !manualIssueForm.productionOrderId ||
                    poBOMItems.length === 0
                  }
                  className="px-4 py-2.5 bg-emerald-900 text-white font-semibold rounded-xl text-sm hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  Save as Draft
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SALES INVOICE MODAL */}
      {isInvModalOpen && (
        <div className="print:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText size={18} className="text-emerald-800" />
                {editingInvoiceNo
                  ? `Edit Draft Invoice (${editingInvoiceNo})`
                  : 'New Sales Invoice / FG Dispatch'}
              </h2>
              <button
                type="button"
                onClick={() => setIsInvModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer bg-transparent border-none"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    value={invForm.invoiceDate}
                    onChange={(e) =>
                      setInvForm({ ...invForm, invoiceDate: e.target.value })
                    }
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Sales Order (Optional)
                  </label>
                  <select
                    value={invForm.salesOrder}
                    onChange={(e) => handleInvoiceSoChange(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="">-- Direct Sale --</option>
                    {salesOrders.map((so) => (
                      <option key={so._id} value={so._id}>
                        {so.orderRef} - {so.buyerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={invForm.customerName}
                    onChange={(e) =>
                      setInvForm({ ...invForm, customerName: e.target.value })
                    }
                    placeholder="Buyer / Customer"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    FG Warehouse *
                  </label>
                  <select
                    required
                    value={invForm.warehouse}
                    onChange={(e) =>
                      setInvForm({ ...invForm, warehouse: e.target.value })
                    }
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-emerald-950"
                  >
                    <option value="">-- Select Warehouse --</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>
                        [{w.warehouseCode}] {w.warehouseName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="p-3 w-1/3">Finished Good Item *</th>
                      <th className="p-3">Color</th>
                      <th className="p-3 text-center w-20">UOM</th>
                      <th className="p-3 text-right w-24">Qty</th>
                      <th className="p-3 text-right w-28">Unit Price</th>
                      <th className="p-3 text-right w-28">Total</th>
                      <th className="p-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invItems.map((row, idx) => (
                      <tr key={idx}>
                        <td className="p-2">
                          <select
                            value={row.finishedGood}
                            onChange={(e) =>
                              handleInvItemChange(
                                idx,
                                'finishedGood',
                                e.target.value,
                              )
                            }
                            className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs"
                          >
                            <option value="">-- Select Finished Good --</option>
                            {finishedGoods.map((fg) => (
                              <option key={fg._id} value={fg._id}>
                                [{fg.itemCode || fg.code}] {fg.itemName || fg.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <select
                            value={row.color}
                            onChange={(e) =>
                              handleInvItemChange(idx, 'color', e.target.value)
                            }
                            className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs"
                          >
                            <option value="">Default</option>
                            {colors.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.colorName || c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2 text-center text-slate-500">
                          {row.uom}
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={row.qty}
                            onChange={(e) =>
                              handleInvItemChange(idx, 'qty', e.target.value)
                            }
                            className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-right font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={row.unitPrice}
                            onChange={(e) =>
                              handleInvItemChange(
                                idx,
                                'unitPrice',
                                e.target.value,
                              )
                            }
                            className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-right font-mono"
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-slate-900">
                          {Number(row.totalPrice || 0).toLocaleString()}
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveInvRow(idx)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer bg-transparent border-none"
                          >
                            <X size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="p-2.5 bg-slate-50 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleAddInvRow}
                    className="px-3 py-1 bg-white border border-slate-200 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> Add Item Row
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <input
                  type="text"
                  value={invForm.remarks}
                  onChange={(e) =>
                    setInvForm({ ...invForm, remarks: e.target.value })
                  }
                  placeholder="Invoice remarks / delivery note..."
                  className="w-full md:w-1/2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <div className="text-base font-bold text-slate-900">
                  Grand Total:{' '}
                  <span className="font-mono text-emerald-900 ml-2">
                    LKR {invGrandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
              <div>
                {editingInvoiceId && editingInvoiceStatus === 'Draft' && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteDraftInvoice(
                        editingInvoiceId,
                        editingInvoiceNo,
                      )
                    }
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} /> Delete Draft
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsInvModalOpen(false)}
                  className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={invSaving}
                  onClick={() => handleSaveInvoice('Draft')}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save size={14} /> Save Draft
                </button>
                <button
                  type="button"
                  disabled={invSaving}
                  onClick={() => handleSaveInvoice('Completed')}
                  className="px-5 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {invSaving ? (
                    <Loader2 className="animate-spin" size={14} />
                  ) : (
                    <>
                      <Check size={14} /> Complete & Deduct Stock
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED SALES INVOICE PRINT VIEW */}
      {printInvoice && (
        <div className="po-print-overlay fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 print:fixed print:inset-0 print:z-[9999] print:bg-white print:p-0 print:block">
          <div className="bg-white w-full max-w-4xl rounded-xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col print:max-w-none print:max-h-none print:border-none print:rounded-none print:shadow-none">
            <div className="print:hidden p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                <Lock size={14} className="text-emerald-700" /> Finalized Sales
                Invoice Print Preview
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border-none cursor-pointer"
                >
                  <Printer size={14} /> Print Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoice(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto text-slate-900 print:p-0 print:overflow-visible">
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
                <div>
                  <h2 className="text-xl font-bold uppercase tracking-wide">
                    Elisha Clothing Pvt Ltd
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Tax / Commercial Sales Invoice & FG Dispatch Note
                  </p>
                </div>
                <div className="text-right text-xs space-y-1">
                  <div>
                    INVOICE NO:{' '}
                    <strong className="font-mono">
                      {printInvoice.invoiceNo}
                    </strong>
                  </div>
                  <div>
                    DATE: <strong>{printInvoice.invoiceDate}</strong>
                  </div>
                  <div>
                    STATUS: <strong>{printInvoice.status}</strong>
                  </div>
                  <div>
                    ISSUED BY: <strong>{printInvoice.createdBy}</strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Customer / Buyer
                  </span>
                  <strong className="text-sm">
                    {printInvoice.customerName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Sales Order / Warehouse
                  </span>
                  <span>
                    {printInvoice.salesOrder?.orderRef || 'Direct'} ·{' '}
                    {printInvoice.warehouse?.warehouseName || 'FG Warehouse'}
                  </span>
                </div>
              </div>

              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 uppercase">
                    <th className="p-2.5 border border-slate-300 w-10 text-center">
                      #
                    </th>
                    <th className="p-2.5 border border-slate-300">
                      Finished Good
                    </th>
                    <th className="p-2.5 border border-slate-300">Shade</th>
                    <th className="p-2.5 border border-slate-300 text-center">
                      UOM
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Qty
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Unit Price
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Total (LKR)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(printInvoice.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 border border-slate-300 text-center">
                        {idx + 1}
                      </td>
                      <td className="p-2.5 border border-slate-300 font-medium">
                        {it.itemName || it.finishedGood?.itemName}{' '}
                        {it.itemCode ? `(${it.itemCode})` : ''}
                      </td>
                      <td className="p-2.5 border border-slate-300">
                        {it.color?.colorName || it.color?.name || 'Default'}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-center">
                        {it.uom || 'Pcs'}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                        {Number(it.qty || 0).toLocaleString()}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                        {Number(it.unitPrice || 0).toFixed(2)}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono font-semibold tabular-nums">
                        {Number(it.totalPrice || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-72 border-t-2 border-slate-900 pt-2 flex justify-between text-sm font-bold">
                  <span>GRAND TOTAL</span>
                  <span className="font-mono tabular-nums">
                    LKR {Number(printInvoice.grandTotal || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-8 pt-14 text-center text-[11px] uppercase font-semibold text-slate-600">
                <div className="border-t border-slate-400 pt-2">
                  Prepared By
                </div>
                <div className="border-t border-slate-400 pt-2">
                  Checked By
                </div>
                <div className="border-t border-slate-400 pt-2">
                  Customer Signature
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaterialIssuing;