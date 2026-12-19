import React, { useState, useEffect } from 'react';
import { Plus, Loader2, ClipboardCheck, Calendar, User, FileText, Truck, Warehouse, X, Check, Printer, ArrowLeft, Search } from 'lucide-react';
import axios from 'axios';

const GRNRegister = () => {
  const [grnList, setGrnList] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [searchableItems, setSearchableItems] = useState([]); 
  const [warehouses, setWarehouses] = useState([]);
  const [colors, setColors] = useState([]); 
  const [transactionTypes, setTransactionTypes] = useState([]); 
  const [approvedPOs, setApprovedPOs] = useState([]);            
  const [issuingList, setIssuingList] = useState([]);            
  const [loading, setLoading] = useState(true);

  const [isListView, setIsListView] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGridExpanded, setIsGridExpanded] = useState(false);
  const [isPrintView, setIsPrintView] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [initLoading, setInitLoading] = useState(false);

  const [grnId, setGrnId] = useState(null);
  const [activeStatus, setActiveStatus] = useState('Draft');
  const [form, setForm] = useState({
    grnDate: new Date().toISOString().split('T')[0],
    grnType: '',         
    purchaseOrder: '',   
    materialIssuing: '', 
    supplier: '',
    invoiceNo: '',
    vehicleNo: '',
    remarks: '',
    globalWarehouse: ''
  });

  const [items, setItems] = useState([]);
  const currentUsername = localStorage.getItem('username') || 'DILUM';

  const loadGRNData = async () => {
    try {
      setLoading(true);
      const [grnRes, supRes, matRes, fgRes, whRes, colRes, txRes, poRes, issRes] = await Promise.all([
        axios.get('http://192.168.1.30:5005/api/grn').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/suppliers').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/materials').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/finished-goods').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/warehouses').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/colors').catch(() => ({ data: [] })),
        axios.get('http://192.168.1.30:5005/api/transaction-types').catch(() => ({ data: [] })), 
        axios.get('http://192.168.1.30:5005/api/grn/approved-pos').catch(() => ({ data: [] })),   
        axios.get('http://192.168.1.30:5005/api/grn/issuing-records').catch(() => ({ data: [] })) 
      ]);

      const combined = [
        ...(matRes.data || []).map(m => ({
          _id: m._id,
          itemCode: m.materialCode || m.itemCode || 'MAT',
          itemName: m.materialName || m.itemName || 'Material',
          uom: m.uom,
          colors: m.colors || [],
          unitPrice: m.unitCost || m.unitPrice || 0,
          itemType: 'Raw Material'
        })),
        ...(fgRes.data || []).map(f => ({
          _id: f._id,
          itemCode: f.itemCode || f.code || 'FG',
          itemName: f.itemName || f.name || 'Finished Good',
          uom: f.uom,
          colors: f.colors || [],
          unitPrice: f.unitCost || f.unitPrice || 0,
          itemType: 'Finished Good'
        }))
      ];

      const txData = txRes.data;
      const parsedTxTypes = Array.isArray(txData) ? txData : (txData.data || []);

      // 🌟 Issuing records නිවැරදිව array එකක් ලෙස ලබා ගැනීම
      const issData = issRes.data;
      const parsedIssuing = Array.isArray(issData) ? issData : (issData.data || issData.issuingRecords || []);

      setGrnList(grnRes.data || []);
      setSuppliers(supRes.data || []);
      setSearchableItems(combined);
      setWarehouses(whRes.data || []);
      setColors(colRes.data || []);
      setTransactionTypes(parsedTxTypes);
      setApprovedPOs(poRes.data || []);
      setIssuingList(parsedIssuing);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => { loadGRNData(); }, []);

  const handleRowClick = (grn) => {
    setGrnId(grn._id);
    setActiveStatus(grn.status || 'Draft');
    
    const warehouseId = grn.items?.[0]?.storeLocation?._id || grn.items?.[0]?.storeLocation || '';

    setForm({
      grnDate: grn.grnDate,
      grnType: grn.grnType?._id || grn.grnType || '',
      purchaseOrder: grn.purchaseOrder?._id || grn.purchaseOrder || '',
      materialIssuing: grn.materialIssuing?._id || grn.materialIssuing || '',
      supplier: grn.supplier?._id || grn.supplier || '',
      invoiceNo: grn.invoiceNo,
      vehicleNo: grn.vehicleNo,
      remarks: grn.remarks,
      globalWarehouse: warehouseId
    });

    if (grn.items && grn.items.length > 0) {
      setItems(grn.items.map(item => {
        const matId = item.material?._id || item.material;
        const matchedObj = searchableItems.find(m => m._id === matId);
        const itemNameStr = matchedObj ? `[${matchedObj.itemCode}] ${matchedObj.itemName}` : '';
        
        return {
          ...item,
          material: matId,
          color: item.color?._id || item.color || '',
          storeLocation: item.storeLocation?._id || item.storeLocation || warehouseId,
          searchQuery: itemNameStr
        };
      }));
    } else {
      setItems([{ material: '', color: '', uom: 'Pcs', receivedQty: 0, unitPrice: 0, totalPrice: 0, storeLocation: warehouseId, searchQuery: '' }]);
    }

    if (grn.status === 'Completed') {
      setIsListView(false);
      setIsPrintView(true);
    } else {
      setIsListView(false);
      setIsGridExpanded(true);
    }
  };

  const handleProceedToMaterialGrid = async (e) => {
    e.preventDefault();
    if (!form.globalWarehouse || !form.grnType) {
      alert("Please select both Target Warehouse and Transaction Type before proceeding.");
      return;
    }
    try {
      setInitLoading(true);
      const initialPayload = {
        grnDate: form.grnDate,
        grnType: form.grnType,
        purchaseOrder: form.purchaseOrder || null,
        materialIssuing: form.materialIssuing || null,
        supplier: form.supplier || null,
        invoiceNo: form.invoiceNo,
        vehicleNo: form.vehicleNo,
        remarks: form.remarks,
        globalWarehouse: form.globalWarehouse,
        status: 'Draft',
        items: [],
        grandTotal: 0,
        createdBy: currentUsername
      };

      const res = await axios.post('http://192.168.1.30:5005/api/grn/save', initialPayload);
      if (res.data && res.data._id) setGrnId(res.data._id);

      setActiveStatus('Draft');
      setIsModalOpen(false);
      setIsListView(false);
      setIsGridExpanded(true);
      setItems([{ material: '', color: '', uom: 'Pcs', receivedQty: 0, unitPrice: 0, totalPrice: 0, storeLocation: form.globalWarehouse, searchQuery: '' }]);
    } catch (err) {
      alert("Failed to initialize GRN profile header.");
    } finally {
      setInitLoading(false);
    }
  };

  const handleItemSelect = (index, selectedItem) => {
    if (activeStatus === 'Completed') return;
    const updatedItems = [...items];
    
    updatedItems[index].material = selectedItem._id;
    updatedItems[index].color = ''; 
    updatedItems[index].uom = selectedItem.uom?.abbreviation || selectedItem.uom?.uomCode || selectedItem.uom || 'Pcs';
    updatedItems[index].unitPrice = selectedItem.unitPrice || 0;
    updatedItems[index].searchQuery = `[${selectedItem.itemCode}] ${selectedItem.itemName}`;
    
    const qty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(updatedItems[index].unitPrice || 0);
    updatedItems[index].totalPrice = qty * price;
    
    setItems(updatedItems);
  };

  const handleItemRowChange = (index, field, value) => {
    if (activeStatus === 'Completed') return; 
    const updatedItems = [...items];
    updatedItems[index][field] = value;

    const qty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(updatedItems[index].unitPrice || 0);
    updatedItems[index].totalPrice = qty * price;
    setItems(updatedItems);
  };

  const getFilteredColorsForMaterial = (materialId) => {
    if (!materialId) return [];
    const selectedMat = searchableItems.find(m => m._id === materialId);
    
    if (selectedMat && selectedMat.colors && selectedMat.colors.length > 0) {
      return colors.filter(c => selectedMat.colors.some(matColor => {
        const matColorId = matColor._id || matColor;
        return String(matColorId) === String(c._id);
      }));
    }
    return colors; 
  };

  const handleRemoveRow = (index) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const grandTotal = items.reduce((sum, item) => sum + (item.totalPrice || 0), 0);

  const handlePostGRN = async (targetStatus) => {
    const validItems = items.filter(i => (i.material?._id || i.material) !== '');
    
    if (validItems.length === 0 && targetStatus !== 'Draft') {
      alert("Please add at least one valid Item before final submission.");
      return;
    }

    const formattedItems = validItems.map(item => {
      const targetWh = item.storeLocation || form.globalWarehouse;
      return {
        material: item.material?._id || item.material,
        color: item.color?._id || item.color || null,
        uom: item.uom || 'Pcs',
        receivedQty: Number(item.receivedQty || 0),
        unitPrice: Number(item.unitPrice || 0),
        totalPrice: Number(item.totalPrice || 0),
        storeLocation: targetWh
      };
    });

    try {
      setSubmitting(true);
      const payload = {
        grnId,
        grnDate: form.grnDate,
        grnType: form.grnType,
        purchaseOrder: form.purchaseOrder || null,
        materialIssuing: form.materialIssuing || null,
        supplier: form.supplier || null,
        invoiceNo: form.invoiceNo,
        vehicleNo: form.vehicleNo,
        remarks: form.remarks,
        globalWarehouse: form.globalWarehouse,
        items: formattedItems,
        grandTotal: Number(grandTotal),
        status: targetStatus,
        createdBy: currentUsername
      };

      await axios.post('http://192.168.1.30:5005/api/grn/save', payload);
      alert(`GRN Transaction successfully processed as ${targetStatus}!`);
      resetViews();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Error processing GRN data validation mapping.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackWithDraftSave = async () => {
    if (activeStatus === 'Draft') {
      await handlePostGRN('Draft');
    } else {
      resetViews();
    }
  };

  const resetViews = () => {
    setGrnId(null);
    setIsGridExpanded(false);
    setIsPrintView(false);
    setIsModalOpen(false);
    setIsListView(true);
    setForm({ grnDate: new Date().toISOString().split('T')[0], grnType: '', purchaseOrder: '', materialIssuing: '', supplier: '', invoiceNo: '', vehicleNo: '', remarks: '', globalWarehouse: '' });
    setItems([]);
    loadGRNData();
  };

  const getStatusColor = (status) => {
    if (status === 'Completed') return 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold';
    return 'bg-slate-100 border-slate-200 text-slate-600 font-medium';
  };

  return (
    <div className="w-full space-y-6 text-sm font-normal text-slate-700 animate-in fade-in duration-200">
      
      {isListView && (
        <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2"><ClipboardCheck className="text-emerald-900" size={20}/> Goods Received Note (GRN)</h2>
            <p className="text-slate-400 text-xs mt-0.5">Manage external logistics receipts, inventory storage nodes and live stock adjustments.</p>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg shadow-xs gap-2 transition-all cursor-pointer"><Plus size={16} /> Process Material GRN</button>
        </div>
      )}

      {isListView && (
        <div className="bg-white rounded-xl border border-slate-100 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-4 px-6">GRN NO</th>
                <th className="py-4 px-6">TYPE</th>
                <th className="py-4 px-6">RECEIPT DATE</th>
                <th className="py-4 px-6">SUPPLIER DISPATCHER</th>
                <th className="py-4 px-6">INVOICE / DC NO</th>
                <th className="py-4 px-6">TOTAL VALUE</th>
                <th className="py-4 px-6">STATUS</th>
                <th className="py-4 px-6">STORED BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {grnList.map((g) => (
                <tr key={g._id} onClick={() => handleRowClick(g)} className="hover:bg-slate-50 cursor-pointer transition-colors">
                  <td className="py-4 px-6 font-bold text-emerald-950">{g.grnNo}</td>
                  <td className="py-4 px-6 font-semibold text-emerald-800">{g.grnType?.typeName || 'General'}</td>
                  <td className="py-4 px-6 text-slate-500">{g.grnDate}</td>
                  <td className="py-4 px-6 text-slate-800">{g.supplier?.supplierName || 'Direct / Opening'}</td>
                  <td className="py-4 px-6 text-slate-600 font-semibold">{g.invoiceNo}</td>
                  <td className="py-4 px-6 font-bold text-slate-800">LKR {g.grandTotal?.toLocaleString()}</td>
                  <td className="py-4 px-6">
                    <span className={`px-2 py-0.5 border rounded text-xs uppercase ${getStatusColor(g.status)}`}>{g.status || 'Draft'}</span>
                  </td>
                  <td className="py-4 px-6 text-slate-400 uppercase text-xs">{g.createdBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-lg rounded-xl flex flex-col shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="p-4 border-b flex justify-between items-center border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2"><ClipboardCheck size={18} className="text-emerald-800"/> Initialize Inbound GRN</h3>
              <button onClick={resetViews} className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer">✕</button>
            </div>
            
            <form onSubmit={handleProceedToMaterialGrid} className="p-5 space-y-4">
              
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">Transaction Type *</label>
                <select 
                  required 
                  value={form.grnType} 
                  onChange={(e) => setForm({...form, grnType: e.target.value, purchaseOrder: '', materialIssuing: ''})} 
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-emerald-950"
                >
                  <option value="">Select Transaction Type</option>
                  {Array.isArray(transactionTypes) && transactionTypes.map(t => (
                    <option key={t._id} value={t._id}>
                      {t.typeName || t.name} ({t.code || t.typeCode})
                    </option>
                  ))}
                </select>
              </div>

              {/* 🌟 100% නිවැරදි කරන ලද Conditional Rendering (PO සහ Issuing සඳහා) */}
              {(() => {
                const selectedTx = transactionTypes.find(t => t._id === form.grnType);
                const code = selectedTx ? (selectedTx.code || selectedTx.typeCode || '').toUpperCase() : '';
                const srcType = selectedTx ? selectedTx.sourceType : '';
                const reqIssuing = selectedTx ? selectedTx.requiresIssuing : false;

                return (
                  <>
                    {(code === 'POP' || code === 'GRN-PO' || srcType === 'with_po' || selectedTx?.requiresPO === true) && (
                      <div className="space-y-1 animate-in fade-in">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">Select Purchase Order (PO) *</label>
                        <select 
                          required 
                          value={form.purchaseOrder} 
                          onChange={(e) => {
                            const poId = e.target.value;
                            const matchedPO = approvedPOs.find(p => p._id === poId);
                            setForm({
                              ...form, 
                              purchaseOrder: poId,
                              supplier: matchedPO?.supplier || ''
                            });
                          }} 
                          className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-slate-800"
                        >
                          <option value="">Choose Approved PO</option>
                          {approvedPOs.map(po => (
                            <option key={po._id} value={po._id}>
                              PO Ref: {po.poNo || po._id.slice(-6).toUpperCase()} (Items: {po.items?.length || 0})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(code === 'RET' || code === 'GRN-ISS' || srcType === 'with_issuing' || reqIssuing === true) && (
                      <div className="space-y-1 animate-in fade-in">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">Select Material Issuing Record *</label>
                        <select 
                          required 
                          value={form.materialIssuing} 
                          onChange={(e) => setForm({...form, materialIssuing: e.target.value})} 
                          className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-slate-800"
                        >
                          <option value="">Choose Issuing Reference</option>
                          {Array.isArray(issuingList) && issuingList.map(iss => (
                            <option key={iss._id} value={iss._id}>
                              Issue Ref: {iss.issueNo || iss._id.slice(-6).toUpperCase()} (Items: {iss.items?.length || 0})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">GRN Arrival Date *</label>
                  <input type="date" required value={form.grnDate} onChange={(e) => setForm({...form, grnDate: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">Invoice / Challan No *</label>
                  <input type="text" required placeholder="INV-001" value={form.invoiceNo} onChange={(e) => setForm({...form, invoiceNo: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {(() => {
                  const selectedTx = transactionTypes.find(t => t._id === form.grnType);
                  const showSup = selectedTx ? (selectedTx.requiresSupplier === true || selectedTx.requiresSupplier === undefined) : true;

                  if (showSup) {
                    return (
                      <div className="space-y-1">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">Select Supplier</label>
                        <select value={form.supplier} onChange={(e) => setForm({...form, supplier: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none">
                          <option value="">Choose Supplier (Optional)</option>
                          {suppliers.map(s => <option key={s._id} value={s._id}>{s.supplierName}</option>)}
                        </select>
                      </div>
                    );
                  }
                  return null;
                })()}

                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">Target Warehouse *</label>
                  <select required value={form.globalWarehouse} onChange={(e) => setForm({...form, globalWarehouse: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-emerald-950">
                    <option value="">Select Target Depot</option>
                    {warehouses.map(w => <option key={w._id} value={w._id}>[{w.warehouseCode}] {w.warehouseName}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">Vehicle Number</label>
                <input type="text" placeholder="WP WP-4530" value={form.vehicleNo} onChange={(e) => setForm({...form, vehicleNo: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none uppercase font-semibold" />
              </div>

              <div className="flex gap-3 pt-3">
                <button type="button" onClick={resetViews} className="flex-1 py-2 bg-slate-100 rounded-lg text-slate-500 font-medium cursor-pointer">Cancel</button>
                <button type="submit" disabled={initLoading} className="flex-1 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center justify-center cursor-pointer">
                  {initLoading ? <Loader2 className="animate-spin" size={16}/> : "Initialize Material Input"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {isGridExpanded && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <button type="button" onClick={handleBackWithDraftSave} className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer">← Back to Registry {activeStatus === 'Draft' && '(Saves Draft)'}</button>
            <div className="text-xs font-semibold px-4 py-2 bg-white rounded-lg border flex gap-4 uppercase">
              <span>Status: <strong className="text-emerald-700">{activeStatus}</strong></span>
              <span>Invoice: <strong className="text-slate-900">{form.invoiceNo}</strong></span>
            </div>
          </div>

          <div className="bg-white rounded-xl border overflow-visible shadow-xs border-slate-100">
            <fieldset disabled={activeStatus === 'Completed'} className="w-full">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b text-[11px] text-slate-400 font-semibold uppercase border-slate-100">
                  <tr>
                    <th className="py-3 px-4 w-5 text-center">#</th>
                    <th className="py-3 px-4 w-1/3">Material / Finished Good Item (Searchable)</th>
                    <th className="py-3 px-4 w-1/4">Color master *</th>
                    <th className="py-3 px-4 w-20 text-center">UOM</th>
                    <th className="py-3 px-4 w-24 text-right">Received Qty</th>
                    <th className="py-3 px-4 w-24 text-right">Unit Cost</th>
                    <th className="py-3 px-4 w-28 text-right">Total</th>
                    {activeStatus === 'Draft' && <th className="py-3 px-4 w-10 text-center"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y font-medium text-slate-700 border-slate-100">
                  {items.map((row, index) => {
                    const filteredColors = getFilteredColorsForMaterial(row.material);
                    const currentSearch = row.searchQuery || '';
                    
                    const matchedItems = searchableItems.filter(m => 
                      (m.itemName || '').toLowerCase().includes(currentSearch.toLowerCase()) ||
                      (m.itemCode || '').toLowerCase().includes(currentSearch.toLowerCase())
                    );

                    return (
                      <tr key={index}>
                        <td className="py-2.5 px-4 text-center text-slate-400 text-xs">{index + 1}</td>
                        <td className="py-2.5 px-4 relative overflow-visible">
                          <div className="relative overflow-visible">
                            <div className="flex items-center bg-slate-50 border rounded-lg px-2 py-1.5">
                              <Search size={14} className="text-slate-400 mr-2 shrink-0"/>
                              <input 
                                type="text"
                                placeholder="Type item code or name..."
                                value={row.searchQuery || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const updated = [...items];
                                  updated[index].searchQuery = val;
                                  if (!val) {
                                    updated[index].material = '';
                                  }
                                  setItems(updated);
                                }}
                                className="w-full bg-transparent text-xs focus:outline-none"
                              />
                            </div>
                            
                            {currentSearch.length > 0 && !row.material && matchedItems.length > 0 && (
                              <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-2xl max-h-56 overflow-y-auto">
                                {matchedItems.map(m => (
                                  <div 
                                    key={m._id}
                                    onClick={() => handleItemSelect(index, m)}
                                    className="px-3 py-2.5 text-xs hover:bg-emerald-50 cursor-pointer flex justify-between items-center border-b border-slate-50 last:border-none"
                                  >
                                    <span className="font-semibold text-slate-800">[{m.itemCode}] {m.itemName}</span>
                                    <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">{m.itemType}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                        
                        <td className="py-2.5 px-4">
                          <select required value={row.color?._id || row.color} onChange={(e) => handleItemRowChange(index, 'color', e.target.value)} disabled={!row.material} className="w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-xs focus:outline-none font-semibold text-emerald-950 disabled:opacity-50">
                            <option value="">{row.material ? "Select Shade / Color" : "Choose Item First"}</option>
                            {filteredColors.map(c => {
                              const finalColorName = c.colorName || c.name || c.nameS || 'Color Active';
                              const finalColorCode = c.colorCode || c.code || 'N/A';
                              return (
                                <option key={c._id} value={c._id}>
                                  {finalColorName} ({finalColorCode})
                                </option>
                              );
                            })}
                          </select>
                        </td>

                        <td className="py-2.5 px-4 text-center text-xs text-slate-400 uppercase">{row.uom}</td>
                        <td className="py-2.5 px-4"><input type="number" required value={row.receivedQty || ''} onChange={(e) => handleItemRowChange(index, 'receivedQty', e.target.value)} placeholder="0" className="w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-right text-xs focus:outline-none font-bold" /></td>
                        <td className="py-2.5 px-4"><input type="number" value={row.unitPrice || ''} onChange={(e) => handleItemRowChange(index, 'unitPrice', e.target.value)} placeholder="0.00" className="w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-right text-xs focus:outline-none" /></td>
                        <td className="py-2.5 px-4 text-right text-slate-900 font-bold text-xs">{(row.totalPrice || 0).toLocaleString()}</td>
                        {activeStatus === 'Draft' && (
                          <td className="py-2.5 px-4 text-center">
                            <button type="button" onClick={() => handleRemoveRow(index)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><X size={14}/></button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              
              {activeStatus === 'Draft' && (
                <div className="p-3 bg-slate-50/50 border-b">
                  <button type="button" onClick={() => setItems([...items, { material: '', color: '', uom: 'Pcs', receivedQty: 0, unitPrice: 0, totalPrice: 0, storeLocation: form.globalWarehouse, searchQuery: '' }])} className="px-3 py-1.5 bg-white border text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs cursor-pointer"><Plus size={14}/> Add Line</button>
                </div>
              )}
            </fieldset>

            <div className="p-6 bg-white flex justify-between items-center border-b border-slate-100">
              <div className="w-1/2">
                <label className="block text-[11px] text-slate-400 font-medium uppercase mb-1">Operational Remarks</label>
                <input type="text" disabled={activeStatus === 'Completed'} value={form.remarks} onChange={(e) => setForm({...form, remarks: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs h-10 focus:outline-none" />
              </div>
              <div className="bg-slate-50 rounded-xl p-4 border flex justify-between items-center w-80 border-slate-100">
                <span className="text-xs font-bold text-slate-500 uppercase">Grand Total:</span>
                <span className="text-emerald-950 font-black text-lg">LKR {grandTotal.toLocaleString()}</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 flex justify-end gap-2 border-slate-100">
              {activeStatus === 'Draft' ? (
                <>
                  <button type="button" onClick={() => handlePostGRN('Draft')} className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg text-sm cursor-pointer">Save Draft</button>
                  <button type="button" onClick={() => handlePostGRN('Completed')} className="px-6 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white font-semibold rounded-lg text-sm flex items-center gap-1.5 shadow-sm cursor-pointer">
                    {submitting ? <Loader2 className="animate-spin" size={16}/> : <><Check size={16}/> Complete GRN & Update Stock</>}
                  </button>
                </>
              ) : (
                <span className="text-xs text-slate-400 italic p-2">This GRN transaction has been fully finalized and the ledger is locked.</span>
              )}
            </div>
          </div>
        </div>
      )}

      {isPrintView && (
        <div className="space-y-6">
          <div className="flex justify-between items-center no-print">
            <button onClick={resetViews} className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"><ArrowLeft size={14}/> Back to Registry</button>
            <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 text-white bg-slate-900 hover:bg-slate-800 font-medium text-xs px-4 py-2 rounded-lg shadow-sm cursor-pointer"><Printer size={14}/> Print GRN Challan Statement</button>
          </div>

          <div className="bg-white rounded-xl p-8 border border-slate-200 max-w-4xl mx-auto space-y-6 shadow-xs text-slate-800">
            <div className="flex justify-between border-b pb-6 border-slate-100">
              <div>
                <h1 className="text-xl font-bold text-slate-900 uppercase tracking-wide">Elisha Clothing Pvt Ltd</h1>
                <p className="text-xs text-slate-400 mt-1">Authorized Goods Received Note Statement (GRN)</p>
              </div>
              <div className="text-right text-xs space-y-1">
                <div>DATE: <span className="font-medium">{form.grnDate}</span></div>
                <div>INVOICE / DC NO: <span className="font-bold text-slate-900">{form.invoiceNo}</span></div>
                <div>STORED BY: <span className="font-semibold uppercase text-emerald-900">{currentUsername}</span></div>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg text-xs space-y-1">
              <div>Supplier Context: <span className="font-bold text-slate-900">{suppliers.find(s=>s._id===form.supplier)?.supplierName || 'Linked Dispatcher'}</span></div>
              <div>Vehicle Logistics Tracker: <span className="font-semibold text-slate-700 uppercase">{form.vehicleNo || 'N/A'}</span></div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                  <th className="p-3 w-8 text-center">#</th>
                  <th className="p-3">Material / Finished Good Item</th>
                  <th className="p-3">Color Shade</th>
                  <th className="p-3 text-center">UOM</th>
                  <th className="p-3 text-right">Received Qty</th>
                  <th className="p-3 text-right">Unit Price</th>
                  <th className="p-3 text-right">Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y font-medium">
                {items.map((row, i) => (
                  <tr key={i}>
                    <td className="p-3 text-center text-slate-400">{i + 1}</td>
                    <td className="p-3 font-semibold text-slate-900">{searchableItems.find(m=>m._id===(row.material?._id||row.material))?.itemName || 'Component'}</td>
                    <td className="p-3 text-slate-600 font-semibold">
                      {(() => {
                        const linkedColor = colors.find(c => c._id === (row.color?._id || row.color));
                        return linkedColor ? (linkedColor.colorName || linkedColor.name || linkedColor.nameS) : 'Default';
                      })()}
                    </td>
                    <td className="p-3 text-center">{row.uom}</td>
                    <td className="p-3 text-right font-bold">{row.receivedQty}</td>
                    <td className="p-3 text-right">{row.unitPrice?.toFixed(2)}</td>
                    <td className="p-3 text-right font-black text-emerald-950">{row.totalPrice?.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t-2 pt-4 flex justify-end">
              <div className="w-80 text-sm font-bold text-slate-900 flex justify-between pt-1">
                <span>GRAND TOTAL VALUE:</span>
                <span className="text-emerald-900 text-base">LKR {grandTotal.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default GRNRegister;