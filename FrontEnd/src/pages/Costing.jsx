import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus,
  Loader2,
  ArrowLeft,
  Check,
  FileSpreadsheet,
  X,
  Printer,
  Search,
} from 'lucide-react';
import API from '../api/axiosInstance';

const Costing = () => {
  // Main Lists States
  const [costingList, setCostingList] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);

  // View Controls
  const [isListView, setIsListView] = useState(true);
  const [isInitialModalOpen, setIsInitialModalOpen] = useState(false);
  const [isSheetExpanded, setIsSheetExpanded] = useState(false);
  const [isPrintView, setIsPrintView] = useState(false);

  // Active Costing Sheet Master States
  const [costingId, setCostingId] = useState(null);
  const [activeStatus, setActiveStatus] = useState('Draft');
  const [initialForm, setInitialForm] = useState({
    costingDate: new Date().toISOString().split('T')[0],
    salesOrder: '',
    workflowTemplate: '',
  });

  // Searchable Sales Order States
  const [soSearch, setSoSearch] = useState('');
  const [isSoDropdownOpen, setIsSoDropdownOpen] = useState(false);
  const soDropdownRef = useRef(null);

  const [items, setItems] = useState([]);
  const [cmCost, setCmCost] = useState(0);
  const [overheadCost, setOverheadCost] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [initiationLoading, setInitiationLoading] = useState(false);

  // Active Dropdowns inside Grid
  const [dbMaterials, setDbMaterials] = useState([]);
  const [dbSuppliers, setDbSuppliers] = useState([]);
  const [colors, setColors] = useState([]);

  const currentUsername = localStorage.getItem('username') || 'DILUM';

  // Close SO search dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (soDropdownRef.current && !soDropdownRef.current.contains(e.target)) {
        setIsSoDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // DATA LOADING
  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [costingRes, soRes, wfRes, matRes, supRes, colRes] =
        await Promise.all([
          API.get('/costing').catch(() => ({ data: [] })),
          API.get('/sales-orders').catch(() => ({ data: [] })),
          API.get('/workflows').catch(() => ({ data: [] })),
          API.get('/materials').catch(() => ({ data: [] })),
          API.get('/suppliers').catch(() => ({ data: [] })),
          API.get('/colors').catch(() => ({ data: [] })),
        ]);

      setCostingList(costingRes.data || []);
      setSalesOrders(soRes.data || []);
      setWorkflows(wfRes.data || []);
      setDbMaterials(matRes.data || []);
      setDbSuppliers(supRes.data || []);
      setColors(colRes.data || []);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Hide Sales Orders that already have a Costing sheet attached
  const usedSalesOrderIds = useMemo(() => {
    const ids = new Set();
    costingList.forEach((c) => {
      const soId =
        c.salesOrder && typeof c.salesOrder === 'object'
          ? c.salesOrder._id
          : c.salesOrder;
      if (soId) ids.add(String(soId));
    });
    return ids;
  }, [costingList]);

  const availableSalesOrders = useMemo(
    () => salesOrders.filter((so) => !usedSalesOrderIds.has(String(so._id))),
    [salesOrders, usedSalesOrderIds]
  );

  const filteredSalesOrders = useMemo(() => {
    const term = soSearch.trim().toLowerCase();
    if (!term) return availableSalesOrders;
    return availableSalesOrders.filter(
      (so) =>
        (so.orderRef || '').toLowerCase().includes(term) ||
        (so.buyerName || '').toLowerCase().includes(term)
    );
  }, [availableSalesOrders, soSearch]);

  // CLICK ROW TO OPEN BASED ON STATUS
  const handleRowClick = (costing) => {
    setCostingId(costing._id);
    setActiveStatus(costing.status || 'Draft');

    setInitialForm({
      costingDate: costing.costingDate,
      salesOrder: costing.salesOrder?._id || costing.salesOrder,
      workflowTemplate:
        costing.workflowTemplate?._id || costing.workflowTemplate,
    });

    if (costing.items && costing.items.length > 0) {
      setItems(
        costing.items.map((item) => ({
          ...item,
          material: item.material?._id || item.material,
          color: item.color?._id || item.color || '',
          supplier: item.supplier?._id || item.supplier || '',
          unitCost: Number(
            item.unitCost !== undefined ? item.unitCost : item.unitPrice || 0
          ),
        }))
      );
    } else {
      const defaultSupplierId = dbSuppliers[0]?._id || '';
      setItems([
        {
          material: '',
          color: '',
          supplier: defaultSupplierId,
          uom: 'Pcs',
          consumption: 0,
          wastagePercentage: 0,
          unitCost: 0,
          totalCost: 0,
          totalWithWastage: 0,
        },
      ]);
    }

    setCmCost(costing.cmCost || 0);
    setOverheadCost(costing.overheadCost || 0);

    if (costing.status === 'Completed') {
      setIsListView(false);
      setIsPrintView(true);
    } else {
      setIsListView(false);
      setIsSheetExpanded(true);
    }
  };

  // INITIATE NEW COSTING MATRIX
  const handleProceedToSheet = async (e) => {
    e.preventDefault();
    if (!initialForm.salesOrder || !initialForm.workflowTemplate) {
      alert(
        'Please search and select a valid Sales Order and Approval Workflow Matrix.'
      );
      return;
    }

    if (usedSalesOrderIds.has(String(initialForm.salesOrder))) {
      alert('A costing sheet is already attached to this Sales Order.');
      return;
    }

    try {
      setInitiationLoading(true);
      const defaultSupplierId = dbSuppliers[0]?._id || '';

      const initialItems = [
        {
          material: '',
          color: '',
          supplier: defaultSupplierId,
          uom: 'Pcs',
          consumption: 0,
          wastagePercentage: 0,
          unitCost: 0,
          totalCost: 0,
          totalWithWastage: 0,
        },
      ];

      const initialPayload = {
        costingDate: initialForm.costingDate,
        salesOrder: initialForm.salesOrder,
        workflowTemplate: initialForm.workflowTemplate,
        items: [],
        totalMaterialCost: 0,
        cmCost: 0,
        overheadCost: 0,
        grandTotal: 0,
        status: 'Draft',
        createdBy: currentUsername,
      };

      const response = await API.post('/costing/save', initialPayload);
      if (response.data && response.data._id) setCostingId(response.data._id);

      setActiveStatus('Draft');
      setIsInitialModalOpen(false);
      setIsListView(false);
      setIsSheetExpanded(true);
      setItems(initialItems);
      setCmCost(0);
      setOverheadCost(0);
    } catch (err) {
      console.error(err);
      alert('Failed to initialize costing draft.');
    } finally {
      setInitiationLoading(false);
    }
  };

  const handleItemRowChange = (index, field, value) => {
    if (activeStatus !== 'Draft') return;

    const updatedItems = [...items];
    updatedItems[index][field] = value;

    if (field === 'material') {
      const selectedMat = dbMaterials.find((m) => m._id === value);
      if (selectedMat) {
        const uomData = selectedMat.uom;
        updatedItems[index]['uom'] =
          uomData && typeof uomData === 'object'
            ? uomData.abbreviation || uomData.name || 'Pcs'
            : uomData || 'Pcs';

        updatedItems[index]['unitCost'] = Number(
          selectedMat.unitCost || selectedMat.unitPrice || 0
        );
      }
    }

    const cnsm = Number(updatedItems[index].consumption || 0);
    const uCost = Number(updatedItems[index].unitCost || 0);
    const wPer = Number(updatedItems[index].wastagePercentage || 0);

    const ttlCost = cnsm * uCost;
    const ttlWithWastage = ttlCost + ttlCost * (wPer / 100);

    updatedItems[index].totalCost = ttlCost;
    updatedItems[index].totalWithWastage = ttlWithWastage;

    setItems(updatedItems);
  };

  const getFilteredColorsForMaterial = (materialId) => {
    if (!materialId) return [];
    const selectedMat = dbMaterials.find((m) => m._id === materialId);
    if (selectedMat && selectedMat.colors && selectedMat.colors.length > 0) {
      return colors.filter((c) =>
        selectedMat.colors.some((matColor) => {
          const matColorId = matColor._id || matColor;
          return String(matColorId) === String(c._id);
        })
      );
    }
    return [];
  };

  const handleAddRow = () => {
    const defaultSupplierId = dbSuppliers[0]?._id || '';
    setItems([
      ...items,
      {
        material: '',
        color: '',
        supplier: defaultSupplierId,
        uom: 'Pcs',
        consumption: 0,
        wastagePercentage: 0,
        unitCost: 0,
        totalCost: 0,
        totalWithWastage: 0,
      },
    ]);
  };

  const handleRemoveRow = (index) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const totalMaterialCost = items.reduce(
    (sum, item) => sum + (item.totalWithWastage || 0),
    0
  );
  const grandTotal =
    totalMaterialCost + Number(cmCost || 0) + Number(overheadCost || 0);

  // SAVE / SUBMIT OPERATION (Always Draft or Pending Approval; never directly Completed)
  const executeSaveOperation = async (finalStatus, isAutoDraft = false) => {
    const safeStatus =
      finalStatus === 'Completed' ? 'Pending Approval' : finalStatus;

    try {
      if (!isAutoDraft) setSubmitting(true);

      const defaultSupplierId = dbSuppliers[0]?._id || '';

      const sanitizedItems = items
        .filter((item) => item.material && String(item.material).trim() !== '')
        .map((item) => ({
          material: item.material,
          color:
            item.color && String(item.color).trim() !== '' ? item.color : null,
          supplier:
            item.supplier && String(item.supplier).trim() !== ''
              ? item.supplier
              : defaultSupplierId,
          uom: String(item.uom || 'Pcs'),
          consumption: Number(item.consumption || 0),
          wastagePercentage: Number(item.wastagePercentage || 0),
          unitCost: Number(item.unitCost || 0),
          totalCost: Number(item.totalCost || 0),
          totalWithWastage: Number(item.totalWithWastage || 0),
        }));

      if (safeStatus === 'Pending Approval' && sanitizedItems.length === 0) {
        if (!isAutoDraft) {
          alert('Please add at least one material line before submitting for approval.');
        }
        return;
      }

      const payload = {
        costingId,
        costingDate: initialForm.costingDate,
        salesOrder: initialForm.salesOrder,
        workflowTemplate: initialForm.workflowTemplate,
        items: sanitizedItems,
        totalMaterialCost: Number(totalMaterialCost),
        cmCost: Number(cmCost || 0),
        overheadCost: Number(overheadCost || 0),
        grandTotal: Number(grandTotal),
        status: safeStatus,
        createdBy: currentUsername,
      };

      await API.post('/costing/save', payload);
      if (!isAutoDraft) {
        alert(
          safeStatus === 'Pending Approval'
            ? 'Costing Sheet submitted for workflow approval!'
            : 'Costing Sheet saved as Draft.'
        );
      }
      resetViews();
    } catch (err) {
      console.error(err);
      if (!isAutoDraft) {
        alert(
          err.response?.data?.message ||
            'Error saving costing profile details.'
        );
      }
    } finally {
      if (!isAutoDraft) setSubmitting(false);
    }
  };

  const handleBackWithDraftSave = async () => {
    if (activeStatus === 'Draft') {
      await executeSaveOperation('Draft', true);
    } else {
      resetViews();
    }
  };

  const resetViews = () => {
    setCostingId(null);
    setSoSearch('');
    setIsSoDropdownOpen(false);
    setIsSheetExpanded(false);
    setIsPrintView(false);
    setIsListView(true);
    loadInitialData();
  };

  const getStatusStyle = (status) => {
    if (status === 'Completed')
      return 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold';
    if (status === 'Pending Approval')
      return 'bg-amber-50 border-amber-200 text-amber-700 font-bold';
    if (status === 'Rejected')
      return 'bg-rose-50 border-rose-200 text-rose-700 font-bold';
    return 'bg-slate-100 border-slate-200 text-slate-600 font-medium';
  };

  if (loading)
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading
        commercial costing registry...
      </div>
    );

  return (
    <div className="w-full space-y-6 text-sm font-normal text-slate-700 animate-in fade-in duration-200">
      {/* HEADER BANNER */}
      <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">
            COSTING Sheet Matrix
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">
            Formulate material yield grids, structural margins, wastage
            allowances and overhead pricing structures.
          </p>
        </div>
        {isListView && (
          <button
            onClick={() => {
              setCostingId(null);
              setInitialForm({
                costingDate: new Date().toISOString().split('T')[0],
                salesOrder: '',
                workflowTemplate: '',
              });
              setSoSearch('');
              setIsSoDropdownOpen(false);
              setIsInitialModalOpen(true);
            }}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg shadow-xs gap-2 transition-all"
          >
            <Plus size={16} /> Create Costing Matrix
          </button>
        )}
      </div>

      {/* --- 1. SAVED COSTINGS ARCHIVE VIEW --- */}
      {isListView && (
        <div className="bg-white rounded-xl border border-slate-100 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-4 px-6">COSTING NO</th>
                <th className="py-4 px-6">DATE</th>
                <th className="py-4 px-6">SALES ORDER REF</th>
                <th className="py-4 px-6">GRAND TOTAL VALUE</th>
                <th className="py-4 px-6">STATUS</th>
                <th className="py-4 px-6">CREATED BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {costingList.length > 0 ? (
                costingList.map((c) => {
                  const orderReferenceText =
                    c.salesOrder && typeof c.salesOrder === 'object'
                      ? c.salesOrder.orderRef || 'Linked Order'
                      : String(c.salesOrder || 'Unlinked SO');

                  return (
                    <tr
                      key={c._id}
                      onClick={() => handleRowClick(c)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-4 px-6 font-semibold text-emerald-950">
                        CST-{c._id.toString().slice(-5).toUpperCase()}
                      </td>
                      <td className="py-4 px-6 text-slate-500">
                        {c.costingDate}
                      </td>
                      <td className="py-4 px-6 text-slate-800">
                        {orderReferenceText}
                      </td>
                      <td className="py-4 px-6 font-bold text-slate-800">
                        LKR {c.grandTotal?.toLocaleString()}
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`px-2 py-0.5 border rounded text-xs uppercase ${getStatusStyle(c.status)}`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-500 font-semibold uppercase">
                        {c.createdBy || 'SYSTEM'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="py-16 text-center text-slate-400 italic"
                  >
                    No active costing matrix records registered in database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* --- 2. INITIAL STEP MODAL (SEARCHABLE SALES ORDER) --- */}
      {isInitialModalOpen && (
        <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-xl border border-slate-100 flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <FileSpreadsheet size={16} className="text-emerald-800" />{' '}
                Costing Matrix Initiation
              </h3>
              <button
                onClick={() => setIsInitialModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleProceedToSheet}
              className="p-5 space-y-4 text-sm"
            >
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Costing Date
                </label>
                <input
                  type="date"
                  required
                  value={initialForm.costingDate}
                  onChange={(e) =>
                    setInitialForm({
                      ...initialForm,
                      costingDate: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 h-11 text-sm focus:outline-none"
                />
              </div>

              {/* Searchable Live Sales Order (excludes already-costed SOs) */}
              <div className="space-y-1 relative" ref={soDropdownRef}>
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Search Live Sales Order *
                </label>
                <div className="relative flex items-center bg-slate-50 border border-slate-200 rounded-lg h-11 px-3 focus-within:border-emerald-700">
                  <Search size={15} className="text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={soSearch}
                    onFocus={() => setIsSoDropdownOpen(true)}
                    onChange={(e) => {
                      setSoSearch(e.target.value);
                      setIsSoDropdownOpen(true);
                      if (initialForm.salesOrder) {
                        setInitialForm((prev) => ({ ...prev, salesOrder: '' }));
                      }
                    }}
                    placeholder="Type SO No or buyer name..."
                    className="w-full bg-transparent font-medium text-slate-800 text-sm focus:outline-none"
                  />
                  {(initialForm.salesOrder || soSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSoSearch('');
                        setInitialForm((prev) => ({ ...prev, salesOrder: '' }));
                        setIsSoDropdownOpen(true);
                      }}
                      className="text-slate-400 hover:text-slate-700 ml-1"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {isSoDropdownOpen && (
                  <div className="absolute left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl z-50 divide-y divide-slate-100">
                    {filteredSalesOrders.length > 0 ? (
                      filteredSalesOrders.map((so) => (
                        <button
                          key={so._id}
                          type="button"
                          onClick={() => {
                            setInitialForm((prev) => ({
                              ...prev,
                              salesOrder: so._id,
                            }));
                            setSoSearch(`${so.orderRef} - ${so.buyerName}`);
                            setIsSoDropdownOpen(false);
                          }}
                          className="w-full px-3 py-2.5 text-left text-xs hover:bg-emerald-50 flex items-center justify-between transition-colors"
                        >
                          <span className="font-semibold text-slate-800">
                            {so.orderRef} - {so.buyerName}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">
                            {so.status}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-3 text-xs text-slate-400 italic text-center">
                        {availableSalesOrders.length === 0
                          ? 'All sales orders already have a costing sheet attached.'
                          : 'No matching uncosted sales orders found.'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Attach Approval Workflow Template *
                </label>
                <select
                  required
                  value={initialForm.workflowTemplate}
                  onChange={(e) =>
                    setInitialForm({
                      ...initialForm,
                      workflowTemplate: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 h-11 text-sm focus:outline-none"
                >
                  <option value="">Select Sign-off Workflow Matrix</option>
                  {workflows.map((wf) => (
                    <option key={wf._id} value={wf._id}>
                      {wf.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInitialModalOpen(false)}
                  className="flex-1 py-2 bg-slate-100 rounded-lg text-slate-500 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={initiationLoading || !initialForm.salesOrder}
                  className="flex-1 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-medium shadow-sm flex items-center justify-center disabled:opacity-50"
                >
                  {initiationLoading ? (
                    <Loader2 className="animate-spin" size={14} />
                  ) : (
                    'Build Sheet Grid'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- 3. EXPANDED GRID WINDOW --- */}
      {isSheetExpanded && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <button
              onClick={handleBackWithDraftSave}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg"
            >
              <ArrowLeft size={14} /> Back to Registry{' '}
              {activeStatus === 'Draft' && '(Saves Draft)'}
            </button>
            <div className="text-xs font-semibold px-4 py-2 bg-white rounded-lg border border-slate-100 flex gap-4">
              <span>
                Status: <strong className="text-emerald-700">{activeStatus}</strong>
              </span>
              <span>
                Order:{' '}
                <strong className="text-emerald-900">
                  {salesOrders.find((s) => s._id === initialForm.salesOrder)
                    ?.orderRef || 'SO'}
                </strong>
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-100 overflow-hidden shadow-sm">
            <fieldset disabled={activeStatus !== 'Draft'} className="w-full">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b border-slate-100 text-[11px] text-slate-400 font-semibold uppercase">
                  <tr>
                    <th className="py-3 px-4 w-5 text-center">#</th>
                    <th className="py-3 px-4 w-1/4">
                      Material Descriptor Code / Name
                    </th>
                    <th className="py-3 px-4 w-1/4">Color master *</th>
                    <th className="py-3 px-4 w-20 text-center">UOM</th>
                    <th className="py-3 px-4 w-24 text-right">Yield (CNSM)</th>
                    <th className="py-3 px-4 w-20 text-right">Wastage W%</th>
                    <th className="py-3 px-4 w-28 text-right">Unit Cost</th>
                    <th className="py-3 px-4 w-32 text-right">
                      Net Total (TTL)
                    </th>
                    <th className="py-3 px-4 w-36 text-right">Total + W%</th>
                    {activeStatus === 'Draft' && (
                      <th className="py-3 px-4 w-12 text-center"></th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {items.map((row, index) => {
                    const filteredColors = getFilteredColorsForMaterial(
                      row.material
                    );
                    const uomDisplay =
                      row.uom && typeof row.uom === 'object'
                        ? row.uom.abbreviation || row.uom.name || 'Pcs'
                        : String(row.uom || 'Pcs');
                    return (
                      <tr key={index}>
                        <td className="py-2.5 px-4 text-center text-slate-400 text-xs">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={row.material}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                'material',
                                e.target.value
                              )
                            }
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none font-medium"
                          >
                            <option value="">Select Material</option>
                            {dbMaterials.map((m) => (
                              <option key={m._id} value={m._id}>
                                [{m.itemCode || 'MAT'}] {m.materialName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            required
                            value={row.color}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                'color',
                                e.target.value
                              )
                            }
                            disabled={!row.material}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none font-semibold text-emerald-950 disabled:opacity-50"
                          >
                            <option value="">
                              {row.material
                                ? 'Select Shade / Color'
                                : 'Choose Material First'}
                            </option>
                            {filteredColors.map((c) => {
                              const finalColorName =
                                c.colorName ||
                                c.name ||
                                c.nameS ||
                                'Color Active';
                              const finalColorCode =
                                c.colorCode || c.code || 'N/A';
                              return (
                                <option key={c._id} value={c._id}>
                                  {finalColorName} ({finalColorCode})
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-center text-xs text-slate-500">
                          {uomDisplay}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            step="any"
                            value={row.consumption || ''}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                'consumption',
                                e.target.value
                              )
                            }
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right text-xs text-slate-800 focus:outline-none font-medium"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            step="any"
                            value={row.wastagePercentage || ''}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                'wastagePercentage',
                                e.target.value
                              )
                            }
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right text-xs text-slate-800 focus:outline-none font-medium"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            step="any"
                            value={row.unitCost || ''}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                'unitCost',
                                e.target.value
                              )
                            }
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right text-xs text-slate-800 focus:outline-none font-medium"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-600 text-xs">
                          {row.totalCost?.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-900 font-semibold text-xs">
                          {row.totalWithWastage?.toFixed(2)}
                        </td>
                        {activeStatus === 'Draft' && (
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(index)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <X size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {activeStatus === 'Draft' && (
                <div className="p-3 bg-slate-50/50 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs transition-all"
                  >
                    <Plus size={14} /> Add Material Line
                  </button>
                </div>
              )}

              <div className="p-6 bg-white grid grid-cols-12 gap-6 items-start font-semibold text-sm">
                <div className="col-span-6 space-y-3">
                  <div className="grid grid-cols-3 gap-3 items-center">
                    <label className="text-xs text-slate-400 uppercase">
                      Styling CM Charges
                    </label>
                    <input
                      type="number"
                      value={cmCost || ''}
                      onChange={(e) => setCmCost(e.target.value)}
                      placeholder="0.00"
                      className="col-span-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none h-10"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3 items-center">
                    <label className="text-xs text-slate-400 uppercase">
                      Factory Overhead Cost
                    </label>
                    <input
                      type="number"
                      value={overheadCost || ''}
                      onChange={(e) => setOverheadCost(e.target.value)}
                      placeholder="0.00"
                      className="col-span-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none h-10"
                    />
                  </div>
                </div>
                <div className="col-span-6 bg-slate-50/40 rounded-xl p-5 border border-slate-100 space-y-2 text-slate-600 font-medium">
                  <div className="flex justify-between border-b pb-2 border-slate-100 text-xs">
                    <span>TOTAL COMPONENT MATERIAL COST:</span>
                    <span className="text-slate-800 font-bold">
                      LKR {totalMaterialCost.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-base pt-1 font-bold text-slate-800">
                    <span>GRAND TOTAL PRICE (TTL + W%):</span>
                    <span className="text-emerald-900 text-lg">
                      LKR {grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </fieldset>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              {activeStatus === 'Draft' ? (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => executeSaveOperation('Draft')}
                    className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg text-sm transition-all"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => executeSaveOperation('Pending Approval')}
                    className="px-6 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white font-semibold rounded-lg text-sm flex items-center gap-1.5 shadow-sm transition-all"
                  >
                    {submitting ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <>
                        <Check size={16} /> Submit for Approval
                      </>
                    )}
                  </button>
                </>
              ) : activeStatus === 'Pending Approval' ? (
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                  Waiting for Approval Workflow (Inbox)
                </span>
              ) : (
                <span className="text-xs text-slate-400 italic p-2">
                  This costing sheet has been fully finalized and the ledger is
                  locked.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- 4. COMPLETED PRINT / INVOICE VIEW --- */}
      {isPrintView && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex justify-between items-center no-print">
            <button
              onClick={resetViews}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg"
            >
              <ArrowLeft size={14} /> Back to Registry
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 text-white bg-slate-900 hover:bg-slate-800 font-medium text-xs px-4 py-2 rounded-lg shadow-sm"
            >
              <Printer size={14} /> Print Costing Sheet
            </button>
          </div>

          <div className="bg-white rounded-xl p-8 border border-slate-200 max-w-4xl mx-auto space-y-6 shadow-xs text-slate-800">
            <div className="flex justify-between border-b pb-6 border-slate-100">
              <div>
                <h1 className="text-xl font-bold text-slate-900 uppercase tracking-wide">
                  Elisha Clothing Pvt Ltd
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Commercial Costing & Yield Matrix Statement
                </p>
              </div>
              <div className="text-right text-xs space-y-1">
                <div>
                  COSTING NO:{' '}
                  <span className="font-bold text-slate-900">
                    CST-{costingId?.toString().slice(-5).toUpperCase()}
                  </span>
                </div>
                <div>
                  DATE:{' '}
                  <span className="font-medium">{initialForm.costingDate}</span>
                </div>
                <div>
                  PREPARED BY:{' '}
                  <span className="font-semibold uppercase">
                    {currentUsername}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg grid grid-cols-2 gap-4 text-xs">
              <div>
                Sales Order Reference:{' '}
                <span className="font-bold block text-sm text-slate-900 mt-0.5">
                  {salesOrders.find((s) => s._id === initialForm.salesOrder)
                    ?.orderRef || 'N/A'}
                </span>
              </div>
              <div>
                Workflow Template Route:{' '}
                <span className="font-bold block text-sm text-slate-900 mt-0.5">
                  {workflows.find((w) => w._id === initialForm.workflowTemplate)
                    ?.code || 'N/A'}
                </span>
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                  <th className="p-3 w-8 text-center">#</th>
                  <th className="p-3">Material Descriptor</th>
                  <th className="p-3">Color Shade</th>
                  <th className="p-3 text-center">UOM</th>
                  <th className="p-3 text-right">Yield</th>
                  <th className="p-3 text-right">Wastage %</th>
                  <th className="p-3 text-right">Unit Cost</th>
                  <th className="p-3 text-right">Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {items.map((row, i) => {
                  const matName =
                    dbMaterials.find((m) => m._id === row.material)
                      ?.materialName || 'Component Material';
                  return (
                    <tr key={i}>
                      <td className="p-3 text-center text-slate-400">
                        {i + 1}
                      </td>
                      <td className="p-3 font-semibold text-slate-900">
                        {matName}
                      </td>
                      <td className="p-3 text-slate-600 font-semibold">
                        {(() => {
                          const linkedColor = colors.find(
                            (c) => c._id === (row.color?._id || row.color)
                          );
                          return linkedColor
                            ? linkedColor.colorName ||
                                linkedColor.name ||
                                linkedColor.nameS
                            : 'Default';
                        })()}
                      </td>
                      <td className="p-3 text-center">{row.uom}</td>
                      <td className="p-3 text-right">{row.consumption}</td>
                      <td className="p-3 text-right">
                        {row.wastagePercentage}%
                      </td>
                      <td className="p-3 text-right">
                        {row.unitCost?.toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-bold">
                        {row.totalWithWastage?.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="border-t-2 border-slate-200 pt-4 flex justify-end">
              <div className="w-80 text-xs space-y-2 font-medium">
                <div className="flex justify-between">
                  <span>Material Net Cost:</span>
                  <span>LKR {totalMaterialCost.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Styling CM charges:</span>
                  <span>LKR {Number(cmCost).toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-b pb-2">
                  <span>Factory Overhead:</span>
                  <span>LKR {Number(overheadCost).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                  <span>GRAND TOTAL VALUE:</span>
                  <span className="text-emerald-900 text-base">
                    LKR {grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-16 text-center text-[10px] uppercase font-bold tracking-wider text-slate-400">
              <div className="border-t pt-2">Prepared By</div>
              <div className="border-t pt-2">Checked By</div>
              <div className="border-t pt-2">Authorized Signature</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Costing;