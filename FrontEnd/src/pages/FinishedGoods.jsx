import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Loader2,
  X,
  Package,
  Pencil,
  Trash2,
  Grid,
  Power,
} from 'lucide-react';
import API from '../api/axiosInstance';

const emptyForm = {
  itemCode: '',
  itemName: '',
  uom: '',
  size: '',
  status: 'Active',
};

const isObjectId = (val) =>
  typeof val === 'string' && /^[a-f\d]{24}$/i.test(val.trim());

const FinishedGoods = () => {
  const [products, setProducts] = useState([]);
  const [uoms, setUoms] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // All | Active | Inactive
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [form, setForm] = useState(emptyForm);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColors, setSelectedColors] = useState([]);
  const [variants, setVariants] = useState([]); // [{ size, color, isActive }]

  // Safe permission check (falls back to enabled if no explicit permission list is stored)
  const canManageCrud = useMemo(() => {
    const role = String(
      localStorage.getItem('role') || localStorage.getItem('userRole') || ''
    ).toUpperCase();
    if (role === 'ADMIN' || role === 'SUPERADMIN') return true;

    const rawPerms = localStorage.getItem('permissions');
    if (!rawPerms) return true;

    try {
      const parsed = JSON.parse(rawPerms);
      if (!Array.isArray(parsed) || parsed.length === 0) return true;
      const upper = parsed.map((p) => String(p).toUpperCase());
      return (
        upper.includes('FINISHED_GOODS_CRUD') ||
        upper.includes('MATERIAL_CRUD') ||
        upper.includes('FG_WRITE') ||
        upper.includes('INVENTORY_CRUD')
      );
    } catch {
      return true;
    }
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [productsRes, uomsRes, sizesRes, colorsRes] = await Promise.all([
        API.get('/finished-goods').catch(() => ({ data: [] })),
        API.get('/uoms').catch(() => ({ data: [] })),
        API.get('/sizes').catch(() => ({ data: [] })),
        API.get('/colors').catch(() => ({ data: [] })),
      ]);

      setProducts(
        Array.isArray(productsRes.data)
          ? productsRes.data
          : productsRes.data?.data || []
      );
      setUoms(
        Array.isArray(uomsRes.data) ? uomsRes.data : uomsRes.data?.data || []
      );
      setSizes(
        Array.isArray(sizesRes.data) ? sizesRes.data : sizesRes.data?.data || []
      );
      setColors(
        Array.isArray(colorsRes.data)
          ? colorsRes.data
          : colorsRes.data?.data || []
      );
    } catch (err) {
      console.error('Error loading finished goods data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getSizeLabel = (sizeVal) => {
    if (!sizeVal) return '';
    if (typeof sizeVal === 'object') {
      return sizeVal.sizeName || sizeVal.sizeCode || sizeVal.code || '';
    }
    const found = sizes.find((s) => String(s._id) === String(sizeVal));
    if (found) return found.sizeName || found.sizeCode || found.code || '';
    return isObjectId(sizeVal) ? '' : String(sizeVal);
  };

  const getUomLabel = (uomVal) => {
    if (!uomVal) return 'N/A';
    if (typeof uomVal === 'object') {
      return uomVal.abbreviation || uomVal.uomCode || uomVal.name || 'N/A';
    }
    const found = uoms.find((u) => String(u._id) === String(uomVal));
    if (found) return found.abbreviation || found.uomCode || found.name || 'N/A';
    return isObjectId(uomVal) ? 'N/A' : String(uomVal);
  };

  const getColorObj = (colorVal) => {
    if (!colorVal) return null;
    if (typeof colorVal === 'object') return colorVal;
    return colors.find((c) => String(c._id) === String(colorVal)) || null;
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setSelectedSizes([]);
    setSelectedColors([]);
    setVariants([]);
    setIsModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    const primarySizeId = product.size?._id || product.size || '';
    const colorIds = (product.colors || [])
      .map((c) => c?._id || c)
      .filter(Boolean);

    const existingVariants = Array.isArray(product.variants)
      ? product.variants.map((v) => ({
          size: v.size?._id || v.size || '',
          color: v.color?._id || v.color || '',
          isActive: v.isActive !== false,
        }))
      : [];

    const sizeIds = Array.from(
      new Set([
        ...(primarySizeId ? [primarySizeId] : []),
        ...existingVariants.map((v) => v.size).filter(Boolean),
      ])
    );

    setForm({
      itemCode: product.itemCode || '',
      itemName: product.itemName || '',
      uom: product.uom?._id || product.uom || '',
      size: primarySizeId,
      status:
        product.status || (product.isActive === false ? 'Inactive' : 'Active'),
    });
    setSelectedSizes(sizeIds);
    setSelectedColors(colorIds);
    setVariants(existingVariants);
    setIsModalOpen(true);
  };

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSizeSelect = (e) => {
    const sizeId = e.target.value;
    if (sizeId && !selectedSizes.includes(sizeId)) {
      const nextSizes = [...selectedSizes, sizeId];
      setSelectedSizes(nextSizes);
      if (!form.size) {
        setForm((prev) => ({ ...prev, size: sizeId }));
      }
    }
    e.target.value = '';
  };

  const removeSize = (sizeId) => {
    const nextSizes = selectedSizes.filter((id) => id !== sizeId);
    setSelectedSizes(nextSizes);
    setVariants((prev) =>
      prev.filter((v) => String(v.size) !== String(sizeId))
    );
    if (String(form.size) === String(sizeId)) {
      setForm((prev) => ({ ...prev, size: nextSizes[0] || '' }));
    }
  };

  const handleColorSelect = (e) => {
    const colorId = e.target.value;
    if (colorId && !selectedColors.includes(colorId)) {
      setSelectedColors((prev) => [...prev, colorId]);
    }
    e.target.value = '';
  };

  const removeColor = (colorId) => {
    setSelectedColors((prev) => prev.filter((id) => id !== colorId));
    setVariants((prev) =>
      prev.filter((v) => String(v.color) !== String(colorId))
    );
  };

  const generateCombinations = () => {
    const sizePool = selectedSizes.length > 0 ? selectedSizes : [form.size || ''];
    const colorPool = selectedColors.length > 0 ? selectedColors : [''];

    const next = [];
    for (const sId of sizePool) {
      for (const cId of colorPool) {
        if (!sId && !cId) continue;
        const existing = variants.find(
          (v) =>
            String(v.size || '') === String(sId) &&
            String(v.color || '') === String(cId)
        );
        next.push({
          size: sId || '',
          color: cId || '',
          isActive: existing ? existing.isActive : true,
        });
      }
    }
    setVariants(next);
  };

  const toggleVariantActive = (idx) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, isActive: !v.isActive } : v))
    );
  };

  const removeVariantRow = (idx) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManageCrud) {
      alert('You do not have permission to modify Finished Goods.');
      return;
    }
    if (!form.itemCode.trim() || !form.itemName.trim() || !form.uom) {
      alert('Please fill all required fields (Item Code, Name, UOM).');
      return;
    }

    const derivedColors = Array.from(
      new Set([
        ...selectedColors,
        ...variants.map((v) => v.color).filter(Boolean),
      ])
    );

    const payload = {
      itemCode: form.itemCode.trim(),
      itemName: form.itemName.trim(),
      uom: form.uom,
      size: form.size || selectedSizes[0] || null,
      colors: derivedColors,
      variants,
      status: form.status,
      isActive: form.status === 'Active',
    };

    try {
      setSubmitting(true);
      if (editingProduct?._id) {
        await API.put(`/finished-goods/${editingProduct._id}`, payload);
      } else {
        await API.post('/finished-goods/create', payload);
      }

      setIsModalOpen(false);
      setEditingProduct(null);
      setForm(emptyForm);
      setSelectedSizes([]);
      setSelectedColors([]);
      setVariants([]);
      await fetchData();
    } catch (err) {
      console.error(err);
      alert(
        err.response?.data?.message ||
          'Failed to save finished good item profile.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (product) => {
    if (!canManageCrud || !product?._id) return;
    const isCurrentlyActive =
      product.status === 'Active' ||
      (product.status !== 'Inactive' && product.isActive !== false);
    const nextStatus = isCurrentlyActive ? 'Inactive' : 'Active';

    try {
      setTogglingId(product._id);
      await API.put(`/finished-goods/${product._id}`, {
        status: nextStatus,
        isActive: nextStatus === 'Active',
      });
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update item status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!canManageCrud || !product?._id) return;
    if (
      !window.confirm(
        `Delete finished good "${product.itemCode} - ${product.itemName}"?`
      )
    ) {
      return;
    }
    try {
      setDeletingId(product._id);
      await API.delete(`/finished-goods/${product._id}`);
      await fetchData();
    } catch (err) {
      alert(
        err.response?.data?.message || 'Failed to delete finished good.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      (p.itemCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.itemName || '').toLowerCase().includes(searchTerm.toLowerCase());

    const isActive =
      p.status === 'Active' ||
      (p.status !== 'Inactive' && p.isActive !== false);
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Active' && isActive) ||
      (statusFilter === 'Inactive' && !isActive);

    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="p-12 text-base flex items-center justify-center gap-2 text-slate-500 font-sans tracking-wide">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Syncing
        finished goods registry indices...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 text-sm font-normal text-slate-700 font-sans tracking-wide">
      {/* HEADER WIDGET */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 w-full">
        <div>
          <h1 className="text-2xl font-normal text-slate-900 tracking-tight">
            Finished Goods Registry
          </h1>
          <p className="text-sm text-slate-500 font-normal mt-1">
            Configure manufactured garment styles, size/color combinations, and
            active status.
          </p>
        </div>
        {canManageCrud && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-normal text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-all gap-2 border-none cursor-pointer"
          >
            <Plus size={18} /> Register New Item
          </button>
        )}
      </div>

      {/* SEARCH & STATUS FILTER */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between w-full">
        <div className="relative w-full max-w-sm">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            <Search size={18} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Item Code or Name..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-normal focus:outline-none focus:border-slate-400 transition-all"
          />
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
          {['All', 'Active', 'Inactive'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border-none cursor-pointer ${
                statusFilter === tab
                  ? 'bg-slate-900 text-white'
                  : 'bg-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* DATA GRID TABLE */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden w-full">
        <div className="overflow-x-auto w-full">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 font-bold tracking-wider text-xs uppercase">
                <th className="p-4 px-6">Item Code</th>
                <th className="p-4">Item Name</th>
                <th className="p-4">Unit (UOM)</th>
                <th className="p-4">Sizes & Combinations</th>
                <th className="p-4">Color Shading Variants</th>
                <th className="p-4">Status</th>
                {canManageCrud && <th className="p-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-normal">
              {filteredProducts.length > 0 ? (
                filteredProducts.map((p, idx) => {
                  const isActive =
                    p.status === 'Active' ||
                    (p.status !== 'Inactive' && p.isActive !== false);
                  const rowVariants = Array.isArray(p.variants)
                    ? p.variants
                    : [];

                  return (
                    <tr
                      key={p._id || `prod-${idx}`}
                      className={`hover:bg-slate-50 transition-colors ${!isActive ? 'opacity-65' : ''}`}
                    >
                      <td className="p-4 px-6 text-sm text-slate-900 font-bold">
                        {p.itemCode}
                      </td>
                      <td className="p-4 text-sm text-slate-800">
                        {p.itemName}
                      </td>
                      <td className="p-4 text-sm text-slate-800">
                        <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded text-xs font-medium">
                          {getUomLabel(p.uom)}
                        </span>
                      </td>
                      <td className="p-4 text-sm">
                        {rowVariants.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {rowVariants.map((v, vIdx) => {
                              const sLabel = getSizeLabel(v.size) || '-';
                              const cObj = getColorObj(v.color);
                              const cLabel =
                                cObj?.colorName || cObj?.name || 'Default';
                              return (
                                <span
                                  key={v._id || `var-${vIdx}`}
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                                    v.isActive === false
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  }`}
                                >
                                  {sLabel} / {cLabel}
                                </span>
                              );
                            })}
                          </div>
                        ) : p.size ? (
                          <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-100 rounded text-xs text-emerald-700 font-bold">
                            {getSizeLabel(p.size) || '-'}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="p-4 text-sm">
                        <div className="flex flex-wrap gap-1.5">
                          {p.colors && p.colors.length > 0 ? (
                            p.colors.map((c, cIdx) => {
                              const cObj = getColorObj(c);
                              return (
                                <span
                                  key={cObj?._id || `color-${cIdx}`}
                                  className="px-2 py-1 bg-white border border-slate-200 rounded-md text-[11px] text-slate-600 flex items-center gap-1.5 shadow-sm"
                                >
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{
                                      backgroundColor:
                                        cObj?.hexCode || cObj?.code || '#ccc',
                                    }}
                                  />
                                  {cObj?.colorName || cObj?.name || 'Color'}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-slate-300 text-xs">-</span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-sm">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canManageCrud && (
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingId === p._id}
                              onClick={() => handleToggleStatus(p)}
                              className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-50 ${
                                isActive
                                  ? 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              }`}
                              title={isActive ? 'Set Inactive' : 'Set Active'}
                            >
                              {togglingId === p._id ? (
                                <Loader2 className="animate-spin" size={14} />
                              ) : (
                                <Power size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                              title="Edit Item"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === p._id}
                              onClick={() => handleDeleteProduct(p)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                              title="Delete Item"
                            >
                              {deletingId === p._id ? (
                                <Loader2 className="animate-spin" size={14} />
                              ) : (
                                <Trash2 size={14} />
                              )}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={canManageCrud ? 7 : 6}
                    className="py-16 text-center text-slate-400 italic bg-white"
                  >
                    No finished garment items match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-xl rounded-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200 shadow-2xl max-h-[92vh]">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Package size={18} className="text-emerald-800" />
                {editingProduct
                  ? `Edit Item · ${editingProduct.itemCode}`
                  : 'Register New Item'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-6 space-y-4 text-sm bg-white overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Item Code *
                  </label>
                  <input
                    type="text"
                    required
                    name="itemCode"
                    value={form.itemCode}
                    onChange={handleChange}
                    placeholder="e.g., ST-5080"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-emerald-800"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Status
                  </label>
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-emerald-800"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  name="itemName"
                  value={form.itemName}
                  onChange={handleChange}
                  placeholder="e.g., ST-5080 BOYS PRINT"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-emerald-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    UOM *
                  </label>
                  <select
                    required
                    name="uom"
                    value={form.uom}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-emerald-800"
                  >
                    <option value="">-- Select Unit --</option>
                    {uoms.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.abbreviation})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Default Size
                  </label>
                  <select
                    name="size"
                    value={form.size}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-emerald-800"
                  >
                    <option value="">-- Optional --</option>
                    {sizes.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.sizeName} ({s.sizeCode || s.code || ''})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-Size & Multi-Color Pool */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Size Pool
                  </label>
                  {selectedSizes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {selectedSizes.map((sId) => (
                        <span
                          key={sId}
                          className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 inline-flex items-center gap-1"
                        >
                          {getSizeLabel(sId) || sId}
                          <button
                            type="button"
                            onClick={() => removeSize(sId)}
                            className="bg-transparent border-none cursor-pointer text-emerald-800 p-0"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <select
                    onChange={handleSizeSelect}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-600"
                  >
                    <option value="">Add sizes for matrix...</option>
                    {sizes.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.sizeName} ({s.sizeCode || s.code || ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500 font-bold uppercase tracking-wider">
                    Color Pool
                  </label>
                  {selectedColors.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {selectedColors.map((cId) => {
                        const cObj = getColorObj(cId);
                        return (
                          <span
                            key={cId}
                            className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-xs text-slate-700 inline-flex items-center gap-1"
                          >
                            {cObj?.colorName || cObj?.name || 'Color'}
                            <button
                              type="button"
                              onClick={() => removeColor(cId)}
                              className="bg-transparent border-none cursor-pointer text-slate-500 p-0"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <select
                    onChange={handleColorSelect}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-600"
                  >
                    <option value="">Add colors for matrix...</option>
                    {colors.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.colorName || c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Combinations Generator */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5">
                    <Grid size={14} className="text-emerald-800" /> Size × Color
                    Combinations ({variants.length})
                  </span>
                  <button
                    type="button"
                    onClick={generateCombinations}
                    className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold border-none cursor-pointer"
                  >
                    Generate Combinations
                  </button>
                </div>

                {variants.length > 0 && (
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 bg-white rounded-lg border border-slate-200">
                    {variants.map((v, idx) => {
                      const cObj = getColorObj(v.color);
                      return (
                        <div
                          key={`${v.size}-${v.color}-${idx}`}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-slate-800">
                            Size:{' '}
                            <span className="text-emerald-800">
                              {getSizeLabel(v.size) || '-'}
                            </span>{' '}
                            · Color:{' '}
                            <span>
                              {cObj?.colorName || cObj?.name || 'Default'}
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleVariantActive(idx)}
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                                v.isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {v.isActive ? 'Active' : 'Inactive'}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeVariantRow(idx)}
                              className="text-slate-400 hover:text-rose-600 bg-transparent border-none cursor-pointer p-0"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold border-none cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white rounded-xl font-bold flex items-center justify-center border-none cursor-pointer text-sm"
                >
                  {submitting ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : editingProduct ? (
                    'Update Item'
                  ) : (
                    'Save Item'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FinishedGoods;