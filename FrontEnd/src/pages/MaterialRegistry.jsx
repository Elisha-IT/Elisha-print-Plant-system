import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Loader2,
  Package,
  X,
  Pencil,
  Trash2,
  Power,
} from 'lucide-react';
import API from '../api/axiosInstance';

// ==========================================
// 1. CREATE / EDIT MATERIAL MODAL COMPONENT
// ==========================================
const MaterialModal = ({ isOpen, onClose, onSaved, editingMaterial }) => {
  const [uoms, setUoms] = useState([]);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);

  const [itemCode, setItemCode] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [selectedUom, setSelectedUom] = useState('');
  const [selectedColors, setSelectedColors] = useState([]);
  const [selectedSize, setSelectedSize] = useState('');
  const [status, setStatus] = useState('Active');

  const [loadingMasters, setLoadingMasters] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [colorSearch, setColorSearch] = useState('');
  const [isColorDropdownOpen, setIsColorDropdownOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const loadMasters = async () => {
      try {
        setLoadingMasters(true);
        const [uomRes, colorRes, sizeRes] = await Promise.all([
          API.get('/uoms').catch(() => ({ data: [] })),
          API.get('/colors').catch(() => ({ data: [] })),
          API.get('/sizes').catch(() => ({ data: [] })),
        ]);
        setUoms(Array.isArray(uomRes.data) ? uomRes.data : uomRes.data?.data || []);
        setColors(Array.isArray(colorRes.data) ? colorRes.data : colorRes.data?.data || []);
        setSizes(Array.isArray(sizeRes.data) ? sizeRes.data : sizeRes.data?.data || []);
      } catch (err) {
        console.error('Error loading master data:', err);
      } finally {
        setLoadingMasters(false);
      }
    };
    loadMasters();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (editingMaterial) {
      setItemCode(editingMaterial.itemCode || '');
      setMaterialName(editingMaterial.materialName || '');
      setSelectedUom(editingMaterial.uom?._id || editingMaterial.uom || '');
      setSelectedSize(editingMaterial.sizeId?._id || editingMaterial.sizeId || editingMaterial.size?._id || '');
      setSelectedColors(
        (editingMaterial.colors || [])
          .map((c) => c?._id || c)
          .filter(Boolean)
      );
      const isActive =
        editingMaterial.status === 'Active' ||
        (editingMaterial.status !== 'Inactive' && editingMaterial.isActive !== false);
      setStatus(isActive ? 'Active' : 'Inactive');
    } else {
      setItemCode('');
      setMaterialName('');
      setSelectedUom('');
      setSelectedColors([]);
      setSelectedSize('');
      setStatus('Active');
    }
    setColorSearch('');
    setIsColorDropdownOpen(false);
  }, [isOpen, editingMaterial]);

  const handleColorToggle = (colorId) => {
    setSelectedColors((prev) =>
      prev.includes(colorId)
        ? prev.filter((id) => id !== colorId)
        : [...prev, colorId]
    );
  };

  const filteredColors = colors.filter((c) =>
    (c.name || c.colorName || '').toLowerCase().includes(colorSearch.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!itemCode.trim() || !materialName.trim() || !selectedUom) {
      alert('Please fill all required asterisk (*) fields.');
      return;
    }

    const payload = {
      itemCode: itemCode.trim().toUpperCase(),
      materialName: materialName.trim(),
      uom: selectedUom,
      colors: selectedColors,
      sizeId: selectedSize || null,
      status,
      isActive: status === 'Active',
    };

    try {
      setSubmitting(true);
      if (editingMaterial?._id) {
        await API.put(`/materials/${editingMaterial._id}`, payload);
      } else {
        await API.post('/materials', payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Failed to save material profile.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-100 flex flex-col overflow-hidden text-sm font-semibold text-slate-700 shadow-none animate-in zoom-in-95 duration-200">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Package size={16} className="text-emerald-800" />
            {editingMaterial
              ? `Edit Material · ${editingMaterial.itemCode}`
              : 'Register New Material'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-all border-none bg-transparent cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto max-h-[75vh]">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400 font-bold uppercase">
                Item Code *
              </label>
              <input
                type="text"
                required
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder="e.g., MAT-FAB-001"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-slate-400 h-11 text-sm uppercase shadow-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400 font-bold uppercase">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-slate-400 h-11 text-sm shadow-none"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">
              Material Name *
            </label>
            <input
              type="text"
              required
              value={materialName}
              onChange={(e) => setMaterialName(e.target.value)}
              placeholder="e.g., 100% Cotton Navy Fabric"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-slate-400 h-11 text-sm shadow-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">
              UOM (Unit of Measure) *
            </label>
            <select
              required
              value={selectedUom}
              onChange={(e) => setSelectedUom(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-medium h-11 text-sm shadow-none"
            >
              <option value="">-- Select Unit --</option>
              {uoms.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.abbreviation})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">
              Size Spec (Optional)
            </label>
            <div className="relative">
              <select
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                disabled={loadingMasters}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-semibold text-emerald-950 h-11 text-sm disabled:opacity-60 pr-10 shadow-none"
              >
                <option value="">-- No Size Assigned (Optional) --</option>
                {sizes
                  .filter((s) => s.status !== 'Inactive')
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.sizeCode || s.sizeName}{' '}
                      {s.sizeDescription ? `- ${s.sizeDescription}` : ''}
                    </option>
                  ))}
              </select>
              {loadingMasters && (
                <div className="absolute right-3 top-3">
                  <Loader2 className="animate-spin text-slate-400" size={16} />
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1 relative">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">
              Available Colors / Variants
            </label>
            <div
              onClick={() => setIsColorDropdownOpen((prev) => !prev)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 cursor-pointer h-11 flex items-center justify-between text-xs shadow-none"
            >
              {selectedColors.length === 0 ? (
                'Search & select colors...'
              ) : (
                <span className="text-emerald-900 font-bold">
                  {selectedColors.length} Color(s) Selected
                </span>
              )}
            </div>
            {isColorDropdownOpen && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg z-50 p-2 space-y-2 max-h-48 overflow-y-auto shadow-none">
                <input
                  type="text"
                  value={colorSearch}
                  onChange={(e) => setColorSearch(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="Filter colors..."
                  className="w-full px-2 py-1 bg-slate-50 border rounded text-xs focus:outline-none font-medium mb-1 shadow-none"
                />
                <div className="space-y-1">
                  {filteredColors.map((c) => {
                    const isChecked = selectedColors.includes(c._id);
                    return (
                      <div
                        key={c._id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleColorToggle(c._id);
                        }}
                        className="flex items-center gap-2 p-1.5 hover:bg-slate-50 rounded cursor-pointer text-xs font-medium"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded border-slate-300 text-emerald-900 focus:ring-emerald-900"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border"
                          style={{ backgroundColor: c.colorCode || c.code || '#ccc' }}
                        />
                        <span className="text-slate-700">{c.name || c.colorName}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-3 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-500 font-bold transition-all border-none shadow-none cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all border-none shadow-none cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="animate-spin" size={14} />
              ) : editingMaterial ? (
                'Update Material'
              ) : (
                'Save Item'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. MAIN MATERIAL REGISTRY COMPONENT
// ==========================================
const MaterialRegistry = () => {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // All | Active | Inactive
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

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
        upper.includes('MATERIAL_CRUD') ||
        upper.includes('MATERIALS_CRUD') ||
        upper.includes('INVENTORY_CRUD') ||
        upper.includes('FINISHED_GOODS_CRUD')
      );
    } catch {
      return true;
    }
  }, []);

  const fetchMaterials = async () => {
    try {
      const response = await API.get('/materials');
      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.data || [];
      setMaterials(data);
    } catch (err) {
      console.error('Error fetching material grid registry:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  const openCreateModal = () => {
    setEditingMaterial(null);
    setIsModalOpen(true);
  };

  const openEditModal = (material) => {
    setEditingMaterial(material);
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (material) => {
    if (!canManageCrud || !material?._id) return;
    const isCurrentlyActive =
      material.status === 'Active' ||
      (material.status !== 'Inactive' && material.isActive !== false);
    const nextStatus = isCurrentlyActive ? 'Inactive' : 'Active';

    try {
      setTogglingId(material._id);
      await API.put(`/materials/${material._id}`, {
        status: nextStatus,
        isActive: nextStatus === 'Active',
      });
      await fetchMaterials();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update material status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteMaterial = async (material) => {
    if (!canManageCrud || !material?._id) return;
    if (
      !window.confirm(
        `Delete material "${material.itemCode} - ${material.materialName}"?`
      )
    ) {
      return;
    }
    try {
      setDeletingId(material._id);
      await API.delete(`/materials/${material._id}`);
      await fetchMaterials();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete material.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredMaterials = materials.filter((m) => {
    const matchesSearch =
      (m.itemCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.materialName || '').toLowerCase().includes(searchTerm.toLowerCase());

    const isActive =
      m.status === 'Active' ||
      (m.status !== 'Inactive' && m.isActive !== false);
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Active' && isActive) ||
      (statusFilter === 'Inactive' && !isActive);

    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2 font-sans">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading
        stock material profiles registry...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 font-sans text-xs font-semibold text-slate-800">
      {/* HEADER WIDGET */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 w-full">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Material Profiles Registry
          </h1>
          <p className="text-sm text-slate-500 font-normal mt-1">
            Configure and monitor core raw fabric rolls, buttons, and accessories logs.
          </p>
        </div>

        {canManageCrud && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-bold text-white bg-emerald-900 hover:bg-emerald-800 rounded-xl transition-all gap-2 border-none shadow-none cursor-pointer"
          >
            <Plus size={18} />
            Register New Material
          </button>
        )}
      </div>

      {/* FILTER SEARCH & STATUS TABS */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between w-full shadow-none">
        <div className="relative w-full max-w-md">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search size={18} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Item Code or Material Name..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-normal focus:outline-none focus:border-slate-400 transition-all shadow-none"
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
                  ? 'bg-emerald-900 text-white'
                  : 'bg-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* MAIN DATA SHEET GRID TABLE */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden w-full shadow-none">
        <div className="overflow-x-auto w-full">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-4 px-6">Item Code</th>
                <th className="p-4 px-6">Material Name</th>
                <th className="p-4 px-6">Unit (UOM)</th>
                <th className="p-4 px-6">Assigned Size</th>
                <th className="p-4 px-6">Color Shading Variants</th>
                <th className="p-4 px-6">Status</th>
                {canManageCrud && <th className="p-4 px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-xs">
              {filteredMaterials.length > 0 ? (
                filteredMaterials.map((material, idx) => {
                  const isActive =
                    material.status === 'Active' ||
                    (material.status !== 'Inactive' && material.isActive !== false);

                  return (
                    <tr
                      key={material._id || idx}
                      className={`hover:bg-slate-50/50 transition-colors ${!isActive ? 'opacity-65' : ''}`}
                    >
                      <td className="p-4 px-6 font-bold text-slate-900 uppercase tracking-wide font-mono">
                        {material.itemCode}
                      </td>
                      <td className="p-4 px-6 font-semibold text-slate-800">
                        {material.materialName}
                      </td>
                      <td className="p-4 px-6">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[11px] font-bold">
                          {material.uom?.abbreviation || material.uom?.name || material.uom || 'Pcs'}
                        </span>
                      </td>
                      <td className="p-4 px-6">
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded text-[11px] font-bold">
                          {material.sizeId?.sizeCode || material.size || '-'}
                        </span>
                      </td>
                      <td className="p-4 px-6">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {material.colors && material.colors.length > 0 ? (
                            material.colors.map((c, cIdx) => (
                              <span
                                key={c._id || cIdx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 border border-slate-200 bg-white rounded-md text-[11px] font-medium text-slate-600"
                              >
                                <span
                                  className="w-2 h-2 rounded-full border border-slate-300 block shrink-0"
                                  style={{ backgroundColor: c.colorCode || c.code || '#ccc' }}
                                />
                                {c.name || c.colorName || 'Variant'}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 text-[11px] italic font-normal">
                              No color shades mapped
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 px-6">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canManageCrud && (
                        <td className="p-4 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingId === material._id}
                              onClick={() => handleToggleStatus(material)}
                              className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-50 ${
                                isActive
                                  ? 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              }`}
                              title={isActive ? 'Set Inactive' : 'Set Active'}
                            >
                              {togglingId === material._id ? (
                                <Loader2 className="animate-spin" size={14} />
                              ) : (
                                <Power size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(material)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                              title="Edit Material"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === material._id}
                              onClick={() => handleDeleteMaterial(material)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                              title="Delete Material"
                            >
                              {deletingId === material._id ? (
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
                    className="py-16 text-center text-slate-400 italic bg-white font-normal"
                  >
                    No matching material master profiles found in database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <MaterialModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingMaterial(null);
        }}
        onSaved={fetchMaterials}
        editingMaterial={editingMaterial}
      />
    </div>
  );
};

export default MaterialRegistry;