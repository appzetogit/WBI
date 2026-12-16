import React, { useState, useEffect } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiList, FiLayout } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import api from '../../../../services/api'; // Using base api instance for authenticated admin requests
import CardShell from '../UserCategories/components/CardShell';
import Modal from '../UserCategories/components/Modal';
import Select from '../../components/common/Select';
import PagedBody from '../../components/common/PagedBody';

const CHOICE_TYPES = new Set(['dropdown', 'multiselect', 'radio']);

const slugifyKey = (label = '') =>
  String(label)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const emptyFieldForm = () => ({
  key: '',
  label: '',
  type: 'text',
  placeholder: '',
  optionsStr: '',
  required: false,
  visible: true,
  editable: true,
  keyTouched: false
});

const emptyConfigForm = () => ({
  role: 'worker',
  formType: 'registration',
  stepName: '',
  stepTitle: '',
  fields: [],
  isActive: true,
  stepNameTouched: false
});

const TogglePill = ({ checked, onChange, label, hint }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    aria-pressed={Boolean(checked)}
    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors ${
      checked ? 'bg-blue-50/80 border-blue-200' : 'bg-gray-50 border-gray-200'
    }`}
  >
    <div className="min-w-0">
      <p className="text-xs font-semibold text-gray-800 leading-tight">{label}</p>
      {hint && <p className="text-[11px] text-gray-500 leading-tight mt-0.5">{hint}</p>}
    </div>
    <span className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </span>
  </button>
);

const FormBuilder = () => {
  const [activeTab, setActiveTab] = useState('fields'); // 'fields' or 'configs'
  
  // Fields State
  const [fields, setFields] = useState([]);
  const [loadingFields, setLoadingFields] = useState(true);
  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [currentField, setCurrentField] = useState(null);
  const [fieldForm, setFieldForm] = useState(emptyFieldForm());
  const [savingField, setSavingField] = useState(false);
  
  // Configs State
  const [configs, setConfigs] = useState([]);
  const [loadingConfigs, setLoadingConfigs] = useState(true);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [currentConfig, setCurrentConfig] = useState(null);
  const [configForm, setConfigForm] = useState(emptyConfigForm());
  const [savingConfig, setSavingConfig] = useState(false);

  // Load Data
  useEffect(() => {
    if (activeTab === 'fields') fetchFields();
    if (activeTab === 'configs') fetchConfigs();
  }, [activeTab]);

  const fetchFields = async () => {
    try {
      setLoadingFields(true);
      const { data } = await api.get('/admin/profile-fields');
      setFields(data.data || []);
    } catch {
      toast.error('Failed to fetch fields');
    } finally {
      setLoadingFields(false);
    }
  };

  const fetchConfigs = async () => {
    try {
      setLoadingConfigs(true);
      const { data } = await api.get('/admin/form-configs');
      setConfigs(data.data || []);
    } catch {
      toast.error('Failed to fetch form configs');
    } finally {
      setLoadingConfigs(false);
    }
  };

  const openFieldModal = (field = null) => {
    setCurrentField(field);
    if (field) {
      setFieldForm({
        key: field.key || '',
        label: field.label || '',
        type: field.type || 'text',
        placeholder: field.placeholder || '',
        optionsStr: (field.options || []).map((o) => o.value || o.label).filter(Boolean).join(', '),
        required: Boolean(field.required),
        visible: field.visible ?? true,
        editable: field.editable ?? true,
        keyTouched: true
      });
    } else {
      setFieldForm(emptyFieldForm());
    }
    setIsFieldModalOpen(true);
  };

  const openConfigModal = (cfg = null) => {
    setCurrentConfig(cfg);
    if (cfg) {
      setConfigForm({
        role: cfg.role || 'worker',
        formType: cfg.formType || 'registration',
        stepName: cfg.stepName || '',
        stepTitle: cfg.stepTitle || '',
        fields: (cfg.fields || []).map((cf) => String(cf?._id || cf)),
        isActive: cfg.isActive ?? true,
        stepNameTouched: true
      });
    } else {
      setConfigForm(emptyConfigForm());
    }
    setIsConfigModalOpen(true);
    fetchFields();
  };

  // Save Field
  const handleSaveField = async (e) => {
    e.preventDefault();
    const label = fieldForm.label.trim();
    const key = fieldForm.key.trim();
    if (!label || !key) {
      toast.error('Label and Key are required');
      return;
    }

    const parsedOptions = CHOICE_TYPES.has(fieldForm.type)
      ? fieldForm.optionsStr
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean)
          .map((v) => ({ label: v, value: v }))
      : [];

    if (CHOICE_TYPES.has(fieldForm.type) && parsedOptions.length === 0) {
      toast.error('Add at least one comma-separated option for this field type');
      return;
    }

    const fieldData = {
      key,
      label,
      type: fieldForm.type,
      placeholder: fieldForm.placeholder.trim(),
      options: parsedOptions,
      required: fieldForm.required,
      visible: fieldForm.visible,
      editable: fieldForm.editable
    };

    setSavingField(true);
    try {
      if (currentField?._id) {
        await api.put(`/admin/profile-fields/${currentField._id}`, fieldData);
        toast.success('Field updated successfully');
      } else {
        await api.post('/admin/profile-fields', fieldData);
        toast.success('Field created successfully');
      }
      setIsFieldModalOpen(false);
      fetchFields();
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to save field');
    } finally {
      setSavingField(false);
    }
  };

  const handleDeleteField = async (id) => {
    if (!window.confirm('Delete this field?')) return;
    try {
      await api.delete(`/admin/profile-fields/${id}`);
      toast.success('Field deleted');
      fetchFields();
    } catch {
      toast.error('Failed to delete field');
    }
  };

  // Save Config
  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!configForm.stepName.trim() || !configForm.stepTitle.trim()) {
      toast.error('Step ID and Step Title are required');
      return;
    }

    const configData = {
      role: configForm.role,
      formType: configForm.formType,
      stepName: configForm.stepName.trim(),
      stepTitle: configForm.stepTitle.trim(),
      fields: configForm.fields,
      isActive: configForm.isActive
    };

    setSavingConfig(true);
    try {
      if (currentConfig?._id) {
        await api.put(`/admin/form-configs/${currentConfig._id}`, configData);
        toast.success('Form config updated');
      } else {
        await api.post('/admin/form-configs', configData);
        toast.success('Form config created');
      }
      setIsConfigModalOpen(false);
      fetchConfigs();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save form config');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDeleteConfig = async (id) => {
    if (!window.confirm('Delete this config?')) return;
    try {
      await api.delete(`/admin/form-configs/${id}`);
      toast.success('Form config deleted');
      fetchConfigs();
    } catch {
      toast.error('Failed to delete form config');
    }
  };

  return (
    <div className="space-y-6 p-4">
      <div className="flex gap-4 border-b border-gray-200">
        <button
          className={`pb-2 px-4 font-bold text-sm flex items-center gap-2 ${activeTab === 'fields' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
          onClick={() => setActiveTab('fields')}
        >
          <FiList /> Profile Fields
        </button>
        <button
          className={`pb-2 px-4 font-bold text-sm flex items-center gap-2 ${activeTab === 'configs' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
          onClick={() => setActiveTab('configs')}
        >
          <FiLayout /> Form Configurations
        </button>
      </div>

      {activeTab === 'fields' && (
        <CardShell title="Dynamic Profile Fields" subtitle="Manage fields that will appear in user profiles">
          <div className="flex justify-end mb-4">
            <button type="button" onClick={() => openFieldModal(null)} className="px-4 py-2 bg-blue-600 text-white rounded-lg flex items-center gap-2 font-semibold">
              <FiPlus /> Add Field
            </button>
          </div>
          <div className="overflow-x-auto bg-white rounded-lg border border-gray-100">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Key / Label</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Type</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Required</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <PagedBody>
                {loadingFields ? <tr><td colSpan="4" className="text-center py-4">Loading...</td></tr> : !fields.length ? <tr><td colSpan="4" className="text-center py-10 text-sm text-gray-400">No profile fields yet. Add a field to start building forms.</td></tr> : fields.map(f => (
                  <tr key={f._id} className="border-b border-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">{f.label}</div>
                      <div className="text-xs text-gray-500">{f.key}</div>
                    </td>
                    <td className="px-4 py-3"><span className="px-2 py-1 bg-gray-100 rounded text-xs">{f.type}</span></td>
                    <td className="px-4 py-3">{f.required ? 'Yes' : 'No'}</td>
                    <td className="px-4 py-3 flex gap-2">
                      <button type="button" onClick={() => openFieldModal(f)} className="text-blue-500"><FiEdit2 /></button>
                      <button type="button" onClick={() => handleDeleteField(f._id)} className="text-red-500"><FiTrash2 /></button>
                    </td>
                  </tr>
                ))}
              </PagedBody>
            </table>
          </div>
        </CardShell>
      )}

      {activeTab === 'configs' && (
        <CardShell title="Form Configurations" subtitle="Build forms by assembling fields">
          <div className="flex justify-end mb-4">
            <button type="button" onClick={() => openConfigModal(null)} className="px-4 py-2 bg-blue-600 text-white rounded-lg flex items-center gap-2 font-semibold">
              <FiPlus /> Create Form Step
            </button>
          </div>
          <div className="overflow-x-auto bg-white rounded-lg border border-gray-100">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Role / Type</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Step Name</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Fields count</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <PagedBody>
                {loadingConfigs ? <tr><td colSpan="4" className="text-center py-4">Loading...</td></tr> : !configs.length ? <tr><td colSpan="4" className="text-center py-10 text-sm text-gray-400">No form steps yet. Create profile fields first, then group them into a step.</td></tr> : configs.map(c => (
                  <tr key={c._id} className="border-b border-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900 capitalize">{c.role}</div>
                      <div className="text-xs text-gray-500 capitalize">{c.formType}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">{c.stepTitle}</div>
                      <div className="text-xs text-gray-500">{c.stepName}</div>
                    </td>
                    <td className="px-4 py-3">{c.fields?.length || 0}</td>
                    <td className="px-4 py-3 flex gap-2">
                      <button type="button" onClick={() => openConfigModal(c)} className="text-blue-500"><FiEdit2 /></button>
                      <button type="button" onClick={() => handleDeleteConfig(c._id)} className="text-red-500"><FiTrash2 /></button>
                    </td>
                  </tr>
                ))}
              </PagedBody>
            </table>
          </div>
        </CardShell>
      )}

      {/* Field Modal */}
      <Modal isOpen={isFieldModalOpen} onClose={() => setIsFieldModalOpen(false)} title={currentField ? "Edit Field" : "Add Field"}>
        <form onSubmit={handleSaveField} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Label (Display Name) *</label>
              <input
                value={fieldForm.label}
                onChange={(e) => {
                  const val = e.target.value;
                  setFieldForm((p) => ({
                    ...p,
                    label: val,
                    key: !currentField && !p.keyTouched ? slugifyKey(val) : p.key
                  }));
                }}
                placeholder="e.g. Emergency Contact Name"
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Key (Unique ID) *</label>
              <input
                value={fieldForm.key}
                disabled={Boolean(currentField)}
                onChange={(e) =>
                  setFieldForm((p) => ({ ...p, key: slugifyKey(e.target.value), keyTouched: true }))
                }
                placeholder="e.g. emergency_contact_name"
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm font-mono disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Field Type *</label>
              <Select
                value={fieldForm.type}
                onChange={(e) => setFieldForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm bg-white"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="email">Email</option>
                <option value="phone">Phone</option>
                <option value="dropdown">Dropdown</option>
                <option value="multiselect">Multi-Select</option>
                <option value="radio">Radio Buttons</option>
                <option value="checkbox">Checkbox</option>
                <option value="date">Date</option>
                <option value="time">Time</option>
                <option value="file">File Upload</option>
                <option value="image">Image Upload</option>
                <option value="address">Address</option>
              </Select>
            </div>

            {CHOICE_TYPES.has(fieldForm.type) ? (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Options (comma separated) *</label>
                <input
                  value={fieldForm.optionsStr}
                  onChange={(e) => setFieldForm((p) => ({ ...p, optionsStr: e.target.value }))}
                  placeholder="e.g. Option A, Option B, Option C"
                  className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Placeholder Hint</label>
                <input
                  value={fieldForm.placeholder}
                  onChange={(e) => setFieldForm((p) => ({ ...p, placeholder: e.target.value }))}
                  placeholder="e.g. Enter full name..."
                  className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <TogglePill
              checked={fieldForm.required}
              onChange={(val) => setFieldForm((p) => ({ ...p, required: val }))}
              label="Required"
              hint="Must be filled"
            />
            <TogglePill
              checked={fieldForm.visible}
              onChange={(val) => setFieldForm((p) => ({ ...p, visible: val }))}
              label="Visible"
              hint="Shown on form"
            />
            <TogglePill
              checked={fieldForm.editable}
              onChange={(val) => setFieldForm((p) => ({ ...p, editable: val }))}
              label="Editable"
              hint="User can update"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setIsFieldModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingField}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
            >
              {savingField ? 'Saving...' : 'Save Field'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Form Step Modal */}
      <Modal isOpen={isConfigModalOpen} onClose={() => setIsConfigModalOpen(false)} title={currentConfig ? "Edit Form Step" : "Create Form Step"}>
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Role</label>
              <Select
                value={configForm.role}
                onChange={(e) => setConfigForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm bg-white"
              >
                <option value="worker">Worker</option>
                <option value="engineer">Engineer</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Form Type</label>
              <Select
                value={configForm.formType}
                onChange={(e) => setConfigForm((p) => ({ ...p, formType: e.target.value }))}
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm bg-white"
              >
                <option value="registration">Registration</option>
                <option value="profile">Profile Update</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Step Title *</label>
              <input
                value={configForm.stepTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setConfigForm((p) => ({
                    ...p,
                    stepTitle: val,
                    stepName: !currentConfig && !p.stepNameTouched ? slugifyKey(val) : p.stepName
                  }));
                }}
                placeholder="e.g. Basic Documents"
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Step ID *</label>
              <input
                value={configForm.stepName}
                onChange={(e) => setConfigForm((p) => ({ ...p, stepName: e.target.value, stepNameTouched: true }))}
                placeholder="e.g. step_1_documents"
                className="w-full border border-gray-200 px-3 py-2 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-700 mb-2 block">Select Fields ({configForm.fields.length} selected)</label>
            <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-gray-50">
              {fields.map((f) => {
                const checked = configForm.fields.includes(String(f._id));
                return (
                  <label
                    key={f._id}
                    className={`flex items-center gap-2 text-xs p-2 rounded-lg border cursor-pointer ${
                      checked ? 'bg-blue-50 border-blue-200 text-blue-900 font-semibold' : 'bg-white border-gray-200 text-gray-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const fid = String(f._id);
                        setConfigForm((p) => ({
                          ...p,
                          fields: e.target.checked ? [...p.fields, fid] : p.fields.filter((id) => id !== fid)
                        }));
                      }}
                    />
                    <span className="truncate">{f.label}</span>
                    <span className="ml-auto text-[10px] text-gray-400 uppercase">{f.type}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <TogglePill
            checked={configForm.isActive}
            onChange={(val) => setConfigForm((p) => ({ ...p, isActive: val }))}
            label="Active Form Step"
            hint="Include this step in the live onboarding/profile flow"
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setIsConfigModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
            >
              {savingConfig ? 'Saving...' : 'Save Form Config'}
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
};

export default FormBuilder;
