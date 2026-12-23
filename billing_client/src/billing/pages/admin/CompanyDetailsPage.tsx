import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { adminApi, adminData, adminError } from '../../../api/admin/admin-api-service';
import { RootState } from '../../../state/store';
import '../master/Master.css';
import '../users/Users.css';

const empty = {
  branchCode: 'MAIN',
  shopName: '',
  address: '',
  gstin: '',
  printType: 1,
  thermalPrintType: 1,
  thermalTxtFile: 0,
  billingType: 1,
  printerName: '',
  bankDetails: '',
  barcodePrinter: '',
  barcodePerRow: 1,
  barcodeWidthMm: 50,
  barcodeHeightMm: 30,
  isEditablePrice: 1,
  isTax: 1,
  isEnableCommission: 1,
  isLoyalty: 0,
  loyaltyPercent: 0,
  productCodePrefix: '',
  whatsappEnabled: 0,
  whatsappPhoneNumberId: '',
  whatsappAccessToken: '',
  whatsappTokenSet: false,
  whatsappTemplateName: '',
  whatsappTemplateLang: 'en',
  whatsappVariableCount: 3,
};

const CompanyDetailsPage: React.FC = () => {
  const isAdmin = Number(useSelector((s: RootState) => s.loginData.isAdmin)) === 1;
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [branchBusy, setBranchBusy] = useState(false);
  const [newBranch, setNewBranch] = useState({ branchCode: '', shopName: '', address: '', gstin: '' });

  useEffect(() => {
    adminApi.company()
      .then((res) => {
        const data = adminData<typeof empty>(res) || empty;
        setForm({
          ...empty,
          ...data,
          branchCode: data.branchCode || 'MAIN',
          billingType: data.billingType === 2 ? 2 : 1,
          thermalPrintType: data.thermalPrintType === 2 ? 2 : 1,
          thermalTxtFile: data.thermalTxtFile === 1 ? 1 : 0,
          barcodePerRow: Number(data.barcodePerRow) || 1,
          barcodeWidthMm: Number(data.barcodeWidthMm) || 50,
          barcodeHeightMm: Number(data.barcodeHeightMm) || 30,
          isEditablePrice: data.isEditablePrice === 0 ? 0 : 1,
          isTax: data.isTax === 0 ? 0 : 1,
          isEnableCommission: data.isEnableCommission === 0 ? 0 : 1,
          isLoyalty: data.isLoyalty === 1 ? 1 : 0,
          loyaltyPercent: Number(data.loyaltyPercent) || 0,
          productCodePrefix: String(data.productCodePrefix || '').toUpperCase(),
          whatsappEnabled: data.whatsappEnabled === 1 ? 1 : 0,
          whatsappPhoneNumberId: String(data.whatsappPhoneNumberId || ''),
          whatsappAccessToken: '',
          whatsappTokenSet: Boolean(data.whatsappTokenSet),
          whatsappTemplateName: String(data.whatsappTemplateName || ''),
          whatsappTemplateLang: String(data.whatsappTemplateLang || 'en'),
          whatsappVariableCount: Number(data.whatsappVariableCount ?? 3),
        });
      })
      .catch((err) => toast.error(adminError(err, 'Could not load company details')));
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.branchCode.trim() || !form.shopName.trim() || !form.address.trim()) {
      toast.warning('Please fill all required fields');
      return;
    }
    if (isAdmin && form.printType === 1 && !form.printerName.trim()) {
      toast.warning('Printer name is required for thermal printing');
      return;
    }
    if (isAdmin && form.gstin && form.gstin.trim().length !== 15) {
      toast.warning('GSTIN must be 15 characters');
      return;
    }
    setBusy(true);
    try {
      await adminApi.saveCompany({
        ...form,
        branchCode: form.branchCode.trim(),
        shopName: form.shopName.trim(),
        address: form.address.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        printerName: form.printType === 1 ? form.printerName.trim() : '',
        thermalPrintType: form.thermalPrintType === 2 ? 2 : 1,
        thermalTxtFile: form.thermalTxtFile === 1 ? 1 : 0,
        bankDetails: form.bankDetails.trim(),
        barcodePrinter: form.barcodePrinter.trim(),
        billingType: form.billingType === 2 ? 2 : 1,
        barcodePerRow: Number(form.barcodePerRow) || 1,
        barcodeWidthMm: Number(form.barcodeWidthMm) || 50,
        barcodeHeightMm: Number(form.barcodeHeightMm) || 30,
        isEditablePrice: form.isEditablePrice === 1 ? 1 : 0,
        isTax: form.isTax === 1 ? 1 : 0,
        isEnableCommission: form.isEnableCommission === 1 ? 1 : 0,
        isLoyalty: form.isLoyalty === 1 ? 1 : 0,
        loyaltyPercent: form.isLoyalty === 1 ? Number(form.loyaltyPercent) || 0 : Number(form.loyaltyPercent) || 0,
        productCodePrefix: form.productCodePrefix.trim().toUpperCase(),
        whatsappEnabled: form.whatsappEnabled === 1 ? 1 : 0,
        whatsappPhoneNumberId: form.whatsappPhoneNumberId.trim(),
        whatsappAccessToken: form.whatsappAccessToken.trim(),
        whatsappTemplateName: form.whatsappTemplateName.trim(),
        whatsappTemplateLang: form.whatsappTemplateLang.trim() || 'en',
        whatsappVariableCount: Number(form.whatsappVariableCount) || 0,
      });
      toast.success('Company details saved');
      setForm((f) => ({ ...f, whatsappAccessToken: '', whatsappTokenSet: f.whatsappTokenSet || Boolean(f.whatsappAccessToken.trim()) }));
    } catch (err) {
      toast.error(adminError(err, 'Failed to save company details'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mst-page">
      <h2 className="mst-title"><i className="fas fa-building" /> Company Details</h2>
      <form onSubmit={onSubmit}>
      <div className="mst-card usr-narrow" style={{ maxWidth: 700 }}>
        <div className="mst-card-h">Shop Settings</div>
        <div className="mst-card-b mst-form one-col">
          <div className="mst-fg">
            <label>Branch Code <span className="req">*</span></label>
            <input className="mst-inp" value={form.branchCode} onChange={(e) => setForm({ ...form, branchCode: e.target.value })} placeholder="MAIN" />
            <div className="mst-note">Used at login when more than one branch exists. Keep it unique.</div>
          </div>
          <div className="mst-fg">
            <label>Trade Name <span className="req">*</span></label>
            <input className="mst-inp" value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} />
          </div>
          <div className="mst-fg">
            <label>Address & Phone Number <span className="req">*</span></label>
            <textarea className="mst-area" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="mst-fg">
            <label>Bank Details</label>
            <textarea className="mst-area" value={form.bankDetails} onChange={(e) => setForm({ ...form, bankDetails: e.target.value })} placeholder="Account Name, Account No, IFSC, Bank, Branch" />
          </div>
          <label className="mst-check">
            <input
              type="checkbox"
              checked={form.isEditablePrice === 1}
              onChange={(e) => setForm({ ...form, isEditablePrice: e.target.checked ? 1 : 0 })}
            />
            Editable price in billing
          </label>
          <div className="mst-note" style={{ marginTop: -6 }}>If checked, billing price can be changed. If unchecked, price is read-only.</div>
          <div className="mst-actions">
            <button className="mst-btn mst-btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Details'}</button>
          </div>
        </div>
      </div>

      {isAdmin && (
      <div className="mst-card usr-narrow" style={{ maxWidth: 700, marginTop: 16 }}>
        <div className="mst-card-h">Admin Settings</div>
        <div className="mst-card-b mst-form one-col">
          <div className="mst-fg">
            <label>Product Code Prefix</label>
            <input
              className="mst-inp"
              maxLength={16}
              value={form.productCodePrefix}
              onChange={(e) => setForm({ ...form, productCodePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
              placeholder="JAS"
            />
            <div className="mst-note">
              Used when adding a product. Example: JAS creates JAS001, JAS002, …
            </div>
          </div>
          <label className="mst-check">
            <input
              type="checkbox"
              checked={form.isTax === 1}
              onChange={(e) => setForm({ ...form, isTax: e.target.checked ? 1 : 0 })}
            />
            Enable tax / GST
          </label>
          <div className="mst-note" style={{ marginTop: -6 }}>
            If checked, billing shows Tax bill (on by default) and GST fields. If unchecked, tax option and GST fields are hidden.
          </div>
          {form.isTax === 1 && (
            <div className="mst-fg">
              <label>GSTIN No</label>
              <input className="mst-inp" maxLength={15} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
              <div className="mst-note">15 character GSTIN (optional)</div>
            </div>
          )}
          <label className="mst-check">
            <input
              type="checkbox"
              checked={form.isEnableCommission === 1}
              onChange={(e) => setForm({ ...form, isEnableCommission: e.target.checked ? 1 : 0 })}
            />
            Enable commission
          </label>
          <div className="mst-note" style={{ marginTop: -6 }}>
            If checked, billing shows the Commission option and related product/customer fields.
          </div>
          <label className="mst-check">
            <input
              type="checkbox"
              checked={form.isLoyalty === 1}
              onChange={(e) => setForm({ ...form, isLoyalty: e.target.checked ? 1 : 0 })}
            />
            Enable loyalty points
          </label>
          <div className="mst-note" style={{ marginTop: -6 }}>
            If checked, each bill credits a % of the bill total to the customer. Next bill can apply it as discount.
          </div>
          {form.isLoyalty === 1 && (
            <div className="mst-fg">
              <label>Loyalty % of bill total</label>
              <input
                className="mst-inp"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={form.loyaltyPercent}
                onChange={(e) => setForm({ ...form, loyaltyPercent: Number(e.target.value) })}
              />
              <div className="mst-note">Example: 5% on a ₹100 bill credits ₹5.00 loyalty.</div>
            </div>
          )}
          <div className="mst-fg">
            <label>Billing Type <span className="req">*</span></label>
            <select className="mst-sel" value={form.billingType} onChange={(e) => setForm({ ...form, billingType: Number(e.target.value) })}>
              <option value={1}>Type</option>
              <option value={2}>Select</option>
            </select>
            <div className="mst-note">Type uses barcode/search. Select shows categories and products like a cafe menu.</div>
          </div>
          <div className="mst-fg">
            <label>Print Format <span className="req">*</span></label>
            <select className="mst-sel" value={form.printType} onChange={(e) => setForm({ ...form, printType: Number(e.target.value), printerName: Number(e.target.value) === 2 ? '' : form.printerName })}>
              <option value={1}>Thermal Printer (58mm/80mm)</option>
              <option value={2}>A4 Paper</option>
            </select>
          </div>
          {form.printType === 1 && (
            <>
              <div className="mst-fg">
                <label>Thermal Print Type <span className="req">*</span></label>
                <select className="mst-sel" value={form.thermalPrintType} onChange={(e) => setForm({ ...form, thermalPrintType: Number(e.target.value) })}>
                  <option value={1}>Local deploy</option>
                  <option value={2}>Cloud deploy</option>
                </select>
                <div className="mst-note">
                  {form.thermalPrintType === 2
                    ? 'Cloud sends the receipt to the shop PC. Keep start-print-agent.bat open while billing.'
                    : 'Local prints on this machine using the Windows printer name below.'}
                </div>
              </div>
              <div className="mst-fg">
                <label>Printer Name <span className="req">*</span></label>
                <input className="mst-inp" value={form.printerName} onChange={(e) => setForm({ ...form, printerName: e.target.value })} placeholder="Windows printer name" />
                <div className="mst-note">Use the Windows printer name, e.g. POS-80</div>
              </div>
              {form.thermalPrintType === 1 && (
                <div className="mst-fg">
                  <label>Save bill as text if print fails</label>
                  <select className="mst-sel" value={form.thermalTxtFile} onChange={(e) => setForm({ ...form, thermalTxtFile: Number(e.target.value) })}>
                    <option value={0}>No</option>
                    <option value={1}>Yes — save in bills folder</option>
                  </select>
                  <div className="mst-note">If the thermal printer fails, save a .txt copy in the bills folder. Off does not save a file.</div>
                </div>
              )}
            </>
          )}
          <div className="mst-fg">
            <label>Barcode Printer Name</label>
            <input className="mst-inp" value={form.barcodePrinter} onChange={(e) => setForm({ ...form, barcodePrinter: e.target.value })} placeholder="Windows printer name" />
            <div className="mst-note">Used for product barcode labels. Falls back to the bill printer name if empty.</div>
          </div>
          <div className="usr-barcode-layout">
            <div className="mst-fg">
              <label>Labels per row</label>
              <input className="mst-inp" type="number" min={1} max={12} value={form.barcodePerRow} onChange={(e) => setForm({ ...form, barcodePerRow: Number(e.target.value) })} />
            </div>
            <div className="mst-fg">
              <label>Width (mm)</label>
              <input className="mst-inp" type="number" min={20} max={210} value={form.barcodeWidthMm} onChange={(e) => setForm({ ...form, barcodeWidthMm: Number(e.target.value) })} />
            </div>
            <div className="mst-fg">
              <label>Height (mm)</label>
              <input className="mst-inp" type="number" min={15} max={150} value={form.barcodeHeightMm} onChange={(e) => setForm({ ...form, barcodeHeightMm: Number(e.target.value) })} />
            </div>
          </div>
          <div className="mst-fg">
            <label>WhatsApp Cloud API</label>
          </div>
          <label className="mst-check">
            <input
              type="checkbox"
              checked={form.whatsappEnabled === 1}
              onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked ? 1 : 0 })}
            />
            Send bills through WhatsApp API (approved template)
          </label>
          <div className="mst-fg">
            <label>Phone number ID</label>
            <input
              className="mst-inp"
              value={form.whatsappPhoneNumberId}
              onChange={(e) => setForm({ ...form, whatsappPhoneNumberId: e.target.value.trim() })}
              placeholder="From WhatsApp → API Setup"
            />
          </div>
          <div className="mst-fg">
            <label>Access token</label>
            <input
              className="mst-inp"
              type="password"
              value={form.whatsappAccessToken}
              onChange={(e) => setForm({ ...form, whatsappAccessToken: e.target.value })}
              placeholder={form.whatsappTokenSet ? 'Saved — paste a new token only to replace it' : 'System user token'}
            />
            <div className="mst-note">Never expires if generated from the system user. Leave blank to keep the saved token.</div>
          </div>
          <div className="mst-fg">
            <label>Template name</label>
            <input
              className="mst-inp"
              value={form.whatsappTemplateName}
              onChange={(e) => setForm({ ...form, whatsappTemplateName: e.target.value })}
              placeholder="approved_template_name"
            />
          </div>
          <div className="mst-fg">
            <label>Template language</label>
            <input
              className="mst-inp"
              value={form.whatsappTemplateLang}
              onChange={(e) => setForm({ ...form, whatsappTemplateLang: e.target.value.trim() })}
              placeholder="en"
            />
            <div className="mst-note">Must match the template, e.g. en, en_US, en_IN.</div>
          </div>
          <div className="mst-fg">
            <label>Template body variables</label>
            <select
              className="mst-sel"
              value={form.whatsappVariableCount}
              onChange={(e) => setForm({ ...form, whatsappVariableCount: Number(e.target.value) })}
            >
              <option value={0}>None</option>
              <option value={1}>1 — {'{{1}}'} amount</option>
              <option value={2}>2 — {'{{1}}'} bill no, {'{{2}}'} amount</option>
              <option value={3}>3 — {'{{1}}'} customer, {'{{2}}'} bill no, {'{{3}}'} amount</option>
              <option value={4}>Order card — order no, product, qty, total</option>
            </select>
          </div>
          <div className="mst-actions">
            <button className="mst-btn mst-btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Details'}</button>
          </div>
        </div>
      </div>
      )}
      </form>

      {isAdmin && (
      <div className="mst-card usr-narrow" style={{ maxWidth: 700, marginTop: 16 }}>
        <div className="mst-card-h">Add Branch</div>
        <form
          className="mst-card-b mst-form one-col"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newBranch.branchCode.trim() || !newBranch.shopName.trim() || !newBranch.address.trim()) {
              toast.warning('Please fill branch code, trade name, and address');
              return;
            }
            setBranchBusy(true);
            try {
              await adminApi.addBranch({
                ...form,
                branchCode: newBranch.branchCode.trim(),
                shopName: newBranch.shopName.trim(),
                address: newBranch.address.trim(),
                gstin: newBranch.gstin.trim().toUpperCase(),
              });
              setNewBranch({ branchCode: '', shopName: '', address: '', gstin: '' });
              toast.success('Branch added. Login with the new branch code to use it.');
            } catch (err) {
              toast.error(adminError(err, 'Failed to add branch'));
            } finally {
              setBranchBusy(false);
            }
          }}
        >
          <div className="mst-note">Creates a separate shop with its own billing, stock, and users. Your current login is copied so you can sign in there.</div>
          <div className="mst-fg">
            <label>Branch Code <span className="req">*</span></label>
            <input className="mst-inp" value={newBranch.branchCode} onChange={(e) => setNewBranch({ ...newBranch, branchCode: e.target.value })} placeholder="BR2" />
          </div>
          <div className="mst-fg">
            <label>Trade Name <span className="req">*</span></label>
            <input className="mst-inp" value={newBranch.shopName} onChange={(e) => setNewBranch({ ...newBranch, shopName: e.target.value })} />
          </div>
          <div className="mst-fg">
            <label>Address & Phone Number <span className="req">*</span></label>
            <textarea className="mst-area" value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} />
          </div>
          {form.isTax === 1 && (
          <div className="mst-fg">
            <label>GSTIN No</label>
            <input className="mst-inp" maxLength={15} value={newBranch.gstin} onChange={(e) => setNewBranch({ ...newBranch, gstin: e.target.value.toUpperCase() })} />
          </div>
          )}
          <div className="mst-actions">
            <button className="mst-btn mst-btn-primary" type="submit" disabled={branchBusy}>{branchBusy ? 'Adding…' : 'Add Branch'}</button>
          </div>
        </form>
      </div>
      )}
    </div>
  );
};

export default CompanyDetailsPage;
