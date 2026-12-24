import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  Copy,
  CreditCard,
  Edit2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  Loader2,
  Printer,
  Search,
  Trash2,
  Upload,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Member, MemberRole, SilkBankData, UserRole } from '../types/silkBank';
import { formatMemberFullAddress, resolveBankProfile } from '../data/wangHinSaSeed';
import { MemberIdCardModal } from './MemberIdCardModal';
import { PassbookPrintModal } from './PassbookPrintModal';
import {
  buildMemberSearchUrl,
  formatBaht,
  formatThaiDate,
  maskNationalId,
} from '../utils/analytics';
import {
  compressMemberPhotoFile,
  isValidThaiNationalId,
  prepareIdCardImageForOcr,
  sanitizeMemberPhotoUrl,
} from '../utils/imageHelper';
import { parseThaiIdCardImage } from '../services/memberOcrService';
import { generateNextMemberCode } from '../utils/offlineSyncQueue';

interface MembersPassbookViewProps {
  data: SilkBankData;
  userRole: UserRole;
  initialMemberQuery?: string;
  boundMemberCode?: string;
  onAddMember: (
    member: Member,
    autoLogin?: { username: string; password: string }
  ) => void;
  onUpdateMember?: (member: Member) => void;
  onDeleteMember?: (memberId: string) => void;
  onUpdateMemberPhoto?: (memberId: string, photoUrl: string | undefined) => void;
}

export const MembersPassbookView: React.FC<MembersPassbookViewProps> = ({
  data,
  userRole,
  initialMemberQuery = '',
  boundMemberCode,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onUpdateMemberPhoto,
}) => {
  const isMemberSelfOnly = userRole === 'MEMBER';
  const [searchQuery, setSearchQuery] = useState(initialMemberQuery);
  const [roleFilter, setRoleFilter] = useState<'ALL' | MemberRole>('ALL');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(() => {
    if (initialMemberQuery) {
      const q = initialMemberQuery.toLowerCase();
      const matched = data.members.find(
        (m) =>
          m.memberCode.toLowerCase() === q ||
          m.id.toLowerCase() === q ||
          m.fullName.toLowerCase().includes(q)
      );
      if (matched) return matched.id;
    }
    return data.members[0]?.id || '';
  });
  const [showFullNid, setShowFullNid] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [idCardMember, setIdCardMember] = useState<Member | null>(null);
  const [isPassbookPrintOpen, setIsPassbookPrintOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (initialMemberQuery) {
      const q = initialMemberQuery.toLowerCase();
      const matched = data.members.find(
        (m) =>
          m.memberCode.toLowerCase() === q ||
          m.id.toLowerCase() === q ||
          m.fullName.toLowerCase().includes(q)
      );
      if (matched) {
        setSelectedMemberId(matched.id);
        return;
      }
    }
    if (data.members.length === 0) {
      if (selectedMemberId !== '') setSelectedMemberId('');
    } else if (!data.members.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId(data.members[0].id);
    }
  }, [data.members, initialMemberQuery, selectedMemberId]);

  const bp = useMemo(
    () => resolveBankProfile(data.bankProfile),
    [data.bankProfile]
  );

  // New Member Form State
  const [namePrefix, setNamePrefix] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState(bp.address);
  const [subDistrict, setSubDistrict] = useState(bp.subDistrict);
  const [district, setDistrict] = useState(bp.district);
  const [province, setProvince] = useState(bp.province);
  const [postalCode, setPostalCode] = useState(bp.postalCode || '');
  const [memberRole, setMemberRole] = useState<MemberRole>('ผู้ผลิตเส้นไหม');
  const [communityGroup, setCommunityGroup] = useState(bp.organizationName);
  const [newMemberPhotoUrl, setNewMemberPhotoUrl] = useState<string | undefined>(
    undefined
  );
  const [createLoginNow, setCreateLoginNow] = useState(false);
  const [newLoginUsername, setNewLoginUsername] = useState('');
  const [newLoginPassword, setNewLoginPassword] = useState('');
  const [addFormError, setAddFormError] = useState<string | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [isScanningIdCard, setIsScanningIdCard] = useState(false);
  const [idCardOcrMessage, setIdCardOcrMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Edit Member Modal State
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editNationalId, setEditNationalId] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editSubDistrict, setEditSubDistrict] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editProvince, setEditProvince] = useState('');
  const [editPostalCode, setEditPostalCode] = useState('');
  const [editRole, setEditRole] = useState<MemberRole>('ผู้ผลิตเส้นไหม');
  const [editGroup, setEditGroup] = useState('');
  const [editStatus, setEditStatus] = useState<Member['status']>('ใช้งาน');

  const openAddMemberModal = () => {
    const suggestedCode = generateNextMemberCode(data.members);
    setNewLoginUsername(suggestedCode.toLowerCase());
    setNewLoginPassword('');
    setCreateLoginNow(false);
    setAddFormError(null);
    setIdCardOcrMessage(null);
    setNamePrefix('');
    setFirstName('');
    setLastName('');
    setNationalId('');
    setPhone('');
    setNewMemberPhotoUrl(undefined);
    setPhotoUploadError(null);
    setVillage(bp.address);
    setSubDistrict(bp.subDistrict);
    setDistrict(bp.district);
    setProvince(bp.province);
    setPostalCode(bp.postalCode || '');
    setCommunityGroup(bp.organizationName);
    setIsAddOpen(true);
  };

  const openEditMemberModal = (member: Member) => {
    setEditingMember(member);
    setEditFullName(member.fullName);
    setEditNationalId(member.nationalId);
    setEditPhone(member.phone);
    setEditVillage(member.village);
    setEditSubDistrict(member.subDistrict);
    setEditDistrict(member.district);
    setEditProvince(member.province || '');
    setEditPostalCode(member.postalCode || '');
    setEditRole(member.role);
    setEditGroup(member.communityGroup);
    setEditStatus(member.status);
  };

  const filteredMembers = useMemo(() => {
    return data.members.filter((m) => {
      if (roleFilter !== 'ALL' && m.role !== roleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.village.toLowerCase().includes(q) ||
          m.subDistrict.toLowerCase().includes(q) ||
          m.district.toLowerCase().includes(q) ||
          (m.province || '').toLowerCase().includes(q) ||
          (m.postalCode || '').includes(q) ||
          m.phone.includes(q)
        );
      }
      return true;
    });
  }, [data.members, roleFilter, searchQuery]);

  const activeMember = useMemo(() => {
    if (isMemberSelfOnly) {
      const code = (boundMemberCode || '').trim().toLowerCase();
      if (!code) return undefined;
      return data.members.find((m) => m.memberCode.toLowerCase() === code);
    }
    return (
      data.members.find((m) => m.id === selectedMemberId) || data.members[0]
    );
  }, [boundMemberCode, data.members, isMemberSelfOnly, selectedMemberId]);

  // Passbook calculations for selected member
  const passbookData = useMemo(() => {
    if (!activeMember) {
      return {
        depositedKg: 0,
        depositedValue: 0,
        totalSalesIncome: 0,
        outstandingLoanBaht: 0,
        ledger: [] as Array<{
          id: string;
          date: string;
          receiptNo: string;
          desc: string;
          productName: string;
          inKg: number;
          outKg: number;
          amountBaht: number;
          runningDepositKg: number;
          statusNote: string;
          isVoided?: boolean;
        }>,
      };
    }

    const memberTxs = [...data.transactions]
      .filter((t) => t.memberId === activeMember.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    let runningDepositKg = 0;
    let totalSalesIncome = 0;
    let outstandingLoanBaht = 0;
    let depositedValue = 0;

    const ledger = memberTxs.map((tx) => {
      const prod = data.products.find((p) => p.id === tx.productId);
      let inKg = 0;
      let outKg = 0;

      if (!tx.isVoided) {
        if (tx.type === 'INBOUND') {
          if (tx.subType === 'ฝากไว้เฉยๆ' || tx.subType === 'ฝากค้ำประกัน') {
            inKg = tx.weightKg;
            runningDepositKg += tx.weightKg;
            depositedValue += tx.totalValue;
          } else {
            // ขายขาดให้ธนาคาร
            inKg = tx.weightKg;
            totalSalesIncome += tx.totalValue;
          }
        } else {
          outKg = tx.weightKg;
          if (tx.subType === 'ถอนคืนจากยอดฝาก') {
            runningDepositKg = Math.max(0, runningDepositKg - tx.weightKg);
          }
          if (
            tx.subType.startsWith('ยืมวัตถุดิบ') &&
            tx.repaymentStatus !== 'ชำระคืนแล้ว'
          ) {
            outstandingLoanBaht += Math.max(0, tx.totalValue - tx.repaidAmount);
          }
        }
      }

      return {
        id: tx.id,
        date: tx.date,
        receiptNo: tx.receiptNo,
        desc: tx.subType,
        productName: prod?.name || tx.productId,
        inKg,
        outKg,
        amountBaht: tx.isVoided ? 0 : tx.totalValue,
        runningDepositKg,
        isVoided: Boolean(tx.isVoided),
        statusNote: tx.isVoided
          ? `ยกเลิกรายการแล้ว${tx.voidReason ? ` (${tx.voidReason})` : ''}`
          : tx.repaymentStatus === 'ไม่มียอดค้าง'
          ? '-'
          : tx.repaymentMethod === 'ผ้าไหมทอเสร็จ'
          ? `${tx.repaymentStatus} (ผ้าไหมทอเสร็จ${
              tx.repaidFabricDetail ? `: ${tx.repaidFabricDetail}` : ''
            })`
          : tx.repaymentStatus,
      };
    });

    return {
      depositedKg: runningDepositKg,
      depositedValue,
      totalSalesIncome,
      outstandingLoanBaht,
      ledger,
    };
  }, [activeMember, data.products, data.transactions]);

  const isActiveMemberReferenced = useMemo(() => {
    if (!activeMember) return true;
    return (
      data.transactions.some((t) => t.memberId === activeMember.id) ||
      data.lots.some((l) => l.producerMemberId === activeMember.id)
    );
  }, [activeMember, data.lots, data.transactions]);

  const combinedNewFullName = useMemo(() => {
    const p = namePrefix.trim();
    const f = firstName.trim();
    const l = lastName.trim();
    const head = p && f ? (p.endsWith('.') ? `${p}${f}` : `${p}${f}`) : `${p}${f}`;
    return [head.trim(), l].filter(Boolean).join(' ').trim();
  }, [namePrefix, firstName, lastName]);

  const handleCreateMember = (e: React.FormEvent) => {
    e.preventDefault();
    setAddFormError(null);
    if (!combinedNewFullName) {
      setAddFormError('กรุณากรอกชื่อหรือชื่อกลุ่มทอผ้า');
      return;
    }

    const cleanLoginUser = newLoginUsername.trim().toLowerCase();
    if (createLoginNow) {
      if (cleanLoginUser.length < 3) {
        setAddFormError('ชื่อผู้ใช้ (Username) สำหรับเข้าระบบต้องมีอย่างน้อย 3 ตัวอักษร');
        return;
      }
      if (newLoginPassword.length < 6) {
        setAddFormError('รหัสผ่านเริ่มต้นต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
        return;
      }
    }

    const nextCode = generateNextMemberCode(data.members);
    const cleanNid = nationalId.replace(/\D/g, '').slice(0, 13);
    const newMember: Member = {
      id: `mem-${Date.now()}`,
      memberCode: nextCode,
      fullName: combinedNewFullName,
      nationalId: cleanNid || '0000000000000',
      phone: phone.trim() || '-',
      village,
      subDistrict,
      district,
      province: province.trim() || undefined,
      postalCode: postalCode.trim() || undefined,
      role: memberRole,
      communityGroup,
      joinedDate: new Date().toISOString().slice(0, 10),
      status: 'ใช้งาน',
      photoUrl: newMemberPhotoUrl,
    };
    onAddMember(
      newMember,
      createLoginNow
        ? { username: cleanLoginUser || nextCode.toLowerCase(), password: newLoginPassword }
        : undefined
    );
    setSelectedMemberId(newMember.id);
    setNamePrefix('');
    setFirstName('');
    setLastName('');
    setNationalId('');
    setPhone('');
    setNewMemberPhotoUrl(undefined);
    setPhotoUploadError(null);
    setIdCardOcrMessage(null);
    setCreateLoginNow(false);
    setNewLoginUsername('');
    setNewLoginPassword('');
    setAddFormError(null);
    setIsAddOpen(false);
  };

  const handleConfirmEditMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !onUpdateMember || !editFullName.trim()) return;
    onUpdateMember({
      ...editingMember,
      fullName: editFullName.trim(),
      nationalId: editNationalId.trim() || '0000000000000',
      phone: editPhone.trim() || '-',
      village: editVillage.trim() || editingMember.village,
      subDistrict: editSubDistrict.trim() || editingMember.subDistrict,
      district: editDistrict.trim() || editingMember.district,
      province: editProvince.trim() || undefined,
      postalCode: editPostalCode.trim() || undefined,
      role: editRole,
      communityGroup: editGroup.trim() || editingMember.communityGroup,
      status: editStatus,
    });
    setEditingMember(null);
  };

  const handleProfilePhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    memberId: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateMemberPhoto) return;
    setPhotoUploadError(null);
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressMemberPhotoFile(file);
      onUpdateMemberPhoto(memberId, compressed);
    } catch (err) {
      setPhotoUploadError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleNewMemberPhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploadError(null);
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressMemberPhotoFile(file);
      setNewMemberPhotoUrl(compressed);
    } catch (err) {
      setPhotoUploadError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleScanIdCardFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIdCardOcrMessage(null);
    setIsScanningIdCard(true);
    try {
      const dataUrl = await prepareIdCardImageForOcr(file);
      const parsed = await parseThaiIdCardImage(dataUrl);

      if (!parsed.isThaiIdCard) {
        setIdCardOcrMessage({
          type: 'warning',
          text:
            parsed.note ||
            'ภาพนี้ดูไม่เหมือนบัตรประจำตัวประชาชนไทย กรุณาลองถ่ายใหม่ให้เห็นเต็มใบและชัดเจน',
        });
        return;
      }

      const filledFields: string[] = [];
      if (parsed.prefix) {
        setNamePrefix(parsed.prefix);
        filledFields.push('คำนำหน้า');
      }
      if (parsed.firstName) {
        setFirstName(parsed.firstName);
        filledFields.push('ชื่อ');
      }
      if (parsed.lastName) {
        setLastName(parsed.lastName);
        filledFields.push('นามสกุล');
      }
      if (parsed.nationalId) {
        setNationalId(parsed.nationalId);
        filledFields.push('เลขบัตร');
      }
      if (parsed.village) {
        setVillage(parsed.village);
        filledFields.push('บ้านเลขที่/หมู่');
      }
      if (parsed.subDistrict) {
        setSubDistrict(parsed.subDistrict);
        filledFields.push('ตำบล');
      }
      if (parsed.district) {
        setDistrict(parsed.district);
        filledFields.push('อำเภอ');
      }
      if (parsed.province) {
        setProvince(parsed.province);
        filledFields.push('จังหวัด');
      }
      if (parsed.postalCode) {
        setPostalCode(parsed.postalCode);
        filledFields.push('รหัสไปรษณีย์');
      }

      if (filledFields.length === 0) {
        setIdCardOcrMessage({
          type: 'warning',
          text: 'ไม่พบข้อความที่ชัดเจนบนบัตร กรุณาถ่ายภาพใหม่ให้สว่างและไม่มีแสงสะท้อน',
        });
        return;
      }

      if (parsed.nationalId && parsed.nationalId.length === 13 && !parsed.nationalIdValidChecksum) {
        setIdCardOcrMessage({
          type: 'warning',
          text: `อ่านข้อมูลสำเร็จ (${filledFields.join(', ')}) แต่เลขบัตรประชาชน 13 หลักไม่ตรงสูตรตรวจสอบ กรุณาตรวจทานตัวเลขก่อนบันทึก`,
        });
      } else {
        setIdCardOcrMessage({
          type: 'success',
          text: `อ่านข้อมูลสำเร็จ (${filledFields.join(', ')}) กรุณาตรวจสอบความถูกต้องก่อนกดบันทึก${parsed.note ? ` · ${parsed.note}` : ''}`,
        });
      }
    } catch (err) {
      setIdCardOcrMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถอ่านข้อมูลจากภาพบัตรประชาชนได้',
      });
    } finally {
      setIsScanningIdCard(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            {isMemberSelfOnly
              ? `สมุดบัญชีธนาคารไหมของฉัน (${boundMemberCode})`
              : 'ทะเบียนสมาชิกและสมุดบัญชีรายบุคคล (Member Passbook)'}
          </h2>
          <p className="text-xs text-stone-500">
            {isMemberSelfOnly
              ? 'ตรวจสอบยอดฝากเส้นไหม ยอดยืมค้างชำระ และพิมพ์บัตรสมาชิก QR ของคุณ'
              : 'ตรวจสอบประวัติสมาชิก เกษตรกรผู้ผลิต กลุ่มทอผ้า ยอดฝากเส้นไหม และยอดยืมคงค้างรายบุคคล'}
          </p>
        </div>
        {userRole === 'COMMITTEE' && (
          <button
            type="button"
            onClick={openAddMemberModal}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            ขึ้นทะเบียนสมาชิกใหม่
          </button>
        )}
      </div>

      {/* Main Split: Member List (Left) + Member Passbook (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Member Directory (hidden when MEMBER account is bound to a specific memberCode) */}
        {!isMemberSelfOnly && (
        <div className="no-print lg:col-span-5 rounded-2xl border border-[#E6DEC8] bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-[#E6DEC8] p-4 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, รหัสสมาชิก, หมู่บ้าน, จังหวัด..."
                className="min-h-[38px] w-full rounded-xl border border-stone-300 pl-9 pr-8 text-sm focus:border-[#1B365D] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
              {[
                { id: 'ALL', label: 'ทั้งหมด' },
                { id: 'ผู้ผลิตเส้นไหม', label: 'ผู้ผลิตไหม' },
                { id: 'ผู้รับซื้อ-ผู้ทอ', label: 'ผู้ทอผ้า' },
                { id: 'ทั้งสองอย่าง', label: 'ผลิต & ทอ' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id as typeof roleFilter)}
                  className={`flex-1 min-h-[32px] rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    roleFilter === tab.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] divide-y divide-stone-100 overflow-y-auto">
            {filteredMembers.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-sm font-medium text-stone-700">
                  {data.members.length === 0
                    ? 'ยังไม่มีข้อมูลสมาชิกในระบบ'
                    : 'ไม่พบรายชื่อสมาชิกที่ค้นหา'}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {data.members.length === 0
                    ? 'กรุณาขึ้นทะเบียนสมาชิกคนแรกเพื่อเปิดสมุดบัญชีและออกบัตร QR'
                    : 'ลองเปลี่ยนคำค้นหาหรือตัวกรองบทบาท'}
                </p>
                {data.members.length === 0 && userRole === 'COMMITTEE' && (
                  <button
                    type="button"
                    onClick={openAddMemberModal}
                    className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#142947]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    ขึ้นทะเบียนสมาชิกคนแรก
                  </button>
                )}
              </div>
            ) : (
              filteredMembers.map((m) => {
                const isSelected = activeMember?.id === m.id;
                const thumbUrl = sanitizeMemberPhotoUrl(m.photoUrl);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMemberId(m.id)}
                    className={`flex w-full items-center gap-3 text-left px-4 py-3.5 transition-colors ${
                      isSelected
                        ? 'bg-[#FCF9F2] ring-1 ring-inset ring-[#1B365D]/25'
                        : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] flex items-center justify-center">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={m.fullName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserIcon className="h-5 w-5 text-[#1B365D]/40" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-stone-900 truncate">
                          {m.fullName}
                        </p>
                        <span className="font-mono text-xs font-medium text-[#1B365D] shrink-0">
                          {m.memberCode}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600 truncate">
                        {m.role} · {formatMemberFullAddress(m)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-400 truncate">
                        โทร {m.phone} · {m.communityGroup}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
        )}

        {/* Member Passbook */}
        <div
          className={`${
            isMemberSelfOnly ? 'lg:col-span-12' : 'lg:col-span-7'
          } overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-2xs ${
            idCardMember ? 'no-print' : ''
          }`}
        >
          <div className="silk-khit-trim" aria-hidden="true" />
          <div className="p-5 sm:p-6">
          {activeMember ? (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6DEC8] pb-4">
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  {/* Member Portrait Avatar */}
                  <div className="flex flex-col items-center gap-1.5 shrink-0">
                    <div className="h-24 w-20 overflow-hidden rounded-2xl border border-[#D4B98C] bg-[#FCF9F2] flex items-center justify-center shadow-2xs">
                      {sanitizeMemberPhotoUrl(activeMember.photoUrl) ? (
                        <img
                          src={sanitizeMemberPhotoUrl(activeMember.photoUrl) || ''}
                          alt={activeMember.fullName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-stone-400">
                          <UserIcon className="h-7 w-7 text-[#1B365D]/35" />
                          <span className="mt-1 text-[9px]">ไม่มีรูปถ่าย</span>
                        </div>
                      )}
                    </div>
                    {userRole === 'COMMITTEE' && onUpdateMemberPhoto && (
                      <div className="no-print flex items-center gap-1">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-2 py-1 text-[10px] font-medium text-[#1B365D] hover:bg-[#FCF9F2]">
                          <Camera className="h-3 w-3 text-[#B87A14]" />
                          <span>
                            {isCompressingPhoto
                              ? 'กำลังย่อ...'
                              : activeMember.photoUrl
                              ? 'เปลี่ยนรูป'
                              : 'อัปโหลดรูป'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isCompressingPhoto}
                            onChange={(e) =>
                              handleProfilePhotoChange(e, activeMember.id)
                            }
                            className="hidden"
                          />
                        </label>
                        {activeMember.photoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMemberPhoto(activeMember.id, undefined)
                            }
                            className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-700"
                            title="ลบรูปถ่าย"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#92400E]">
                      <BookOpen className="h-4 w-4" />
                      <span>สมุดบัญชีธนาคารไหมรายบุคคล</span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-stone-900">
                      {activeMember.fullName}
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-600">
                      รหัสสมาชิก{' '}
                      <span className="font-mono font-semibold text-stone-900">
                        {activeMember.memberCode}
                      </span>{' '}
                      · {activeMember.role} · {formatMemberFullAddress(activeMember)}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-stone-500">
                      <span>
                        เลขบัตรประชาชน:{' '}
                        <span className="font-mono">
                          {userRole === 'COMMITTEE' && showFullNid
                            ? activeMember.nationalId
                            : maskNationalId(activeMember.nationalId)}
                        </span>
                      </span>
                      {userRole === 'COMMITTEE' && (
                        <button
                          type="button"
                          onClick={() => setShowFullNid((v) => !v)}
                          className="no-print inline-flex items-center gap-1 text-[#1B365D] hover:underline"
                        >
                          {showFullNid ? (
                            <>
                              <EyeOff className="h-3 w-3" /> ซ่อน
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" /> แสดงเต็ม
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {photoUploadError && (
                      <p className="no-print mt-1.5 text-[11px] font-medium text-red-700">
                        {photoUploadError}
                      </p>
                    )}

                    <div className="no-print mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIdCardMember(activeMember)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1B365D] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-[#142947] active:scale-[0.98] transition-all whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-[#F4D58D]" />
                        ออกบัตรสมาชิก (หน้า-หลัง)
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPassbookPrintOpen(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 active:scale-[0.98] transition-all whitespace-nowrap"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        พิมพ์สมุดบัญชี
                      </button>
                      {userRole === 'COMMITTEE' && onUpdateMember && (
                        <button
                          type="button"
                          onClick={() => openEditMemberModal(activeMember)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9CEB8] bg-[#FCF9F2] px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-[#F3ECE0] active:scale-[0.98] transition-all whitespace-nowrap"
                        >
                          <Edit2 className="h-3.5 w-3.5 text-[#B87A14]" />
                          แก้ไขข้อมูล
                        </button>
                      )}
                      {userRole === 'COMMITTEE' &&
                        onDeleteMember &&
                        !isActiveMemberReferenced && (
                          <button
                            type="button"
                            onClick={() => onDeleteMember(activeMember.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 active:scale-[0.98] transition-all whitespace-nowrap"
                            title="ลบสมาชิก (ลบได้เฉพาะสมาชิกที่ยังไม่มีธุรกรรมหรือล็อตอ้างอิง)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            ลบ
                          </button>
                        )}
                    </div>
                  </div>
                </div>

                {/* Scannable Member QR Profile Card */}
                <div className="flex flex-col items-center rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-3 text-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setIdCardMember(activeMember)}
                    className="rounded-xl border border-[#D4B98C] bg-white p-1.5 shadow-2xs transition-transform hover:scale-[1.03]"
                    title="คลิกเพื่อเปิดบัตรประจำตัวสมาชิก (หน้า-หลัง) พร้อม QR Code"
                  >
                    <QRCodeSVG
                      value={buildMemberSearchUrl(activeMember.memberCode)}
                      size={74}
                      level="M"
                      fgColor="#1B365D"
                      bgColor="#ffffff"
                    />
                  </button>
                  <span className="mt-1.5 font-mono text-[10px] font-semibold text-[#1B365D] tabular-nums">
                    QR {activeMember.memberCode}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = buildMemberSearchUrl(activeMember.memberCode);
                      try {
                        await navigator.clipboard.writeText(url);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      } catch {
                        // Clipboard blocked silently in restricted context
                      }
                    }}
                    className="no-print mt-0.5 inline-flex items-center gap-1 text-[10px] text-stone-500 hover:text-[#1B365D]"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-700" />
                        <span className="text-emerald-700 font-medium">คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>คัดลอกลิงก์ค้นหา</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Passbook Balances */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-3.5">
                  <p className="text-xs text-stone-500">ยอดฝากเส้นไหมคงเหลือ</p>
                  <p className="mt-1 font-mono text-lg font-bold text-stone-900 tabular-nums">
                    {passbookData.depositedKg.toFixed(1)} กก.
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    มูลค่าฝาก {formatBaht(passbookData.depositedValue)} บาท
                  </p>
                </div>

                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-3.5">
                  <p className="text-xs text-stone-500">ยอดยืมค้างชำระ</p>
                  <p
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      passbookData.outstandingLoanBaht > 0
                        ? 'text-red-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {formatBaht(passbookData.outstandingLoanBaht)} บาท
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {passbookData.outstandingLoanBaht > 0
                      ? 'มียอดรอส่งคืนธนาคาร'
                      : 'ไม่มีภาระหนี้ค้าง'}
                  </p>
                </div>

                <div className="rounded-lg border border-[#E6DEC8] bg-[#FCF9F2] p-3.5">
                  <p className="text-xs text-stone-500">รายได้ขายไหมสะสม</p>
                  <p className="mt-1 font-mono text-lg font-bold text-stone-900 tabular-nums">
                    {formatBaht(passbookData.totalSalesIncome)} บาท
                  </p>
                  <p className="text-[11px] text-stone-500">
                    สมาชิกตั้งแต่ {formatThaiDate(activeMember.joinedDate)}
                  </p>
                </div>
              </div>

              {/* Passbook Ledger Table */}
              <div className="mt-5 overflow-x-auto rounded-lg border border-[#E6DEC8]">
                <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E6DEC8] bg-[#FCF9F2] font-semibold text-stone-600">
                      <th className="px-3 py-2.5">วันที่ / เลขที่</th>
                      <th className="px-3 py-2.5">รายการ / ชนิดเส้นไหม</th>
                      <th className="px-3 py-2.5 text-right">รับเข้า/ฝาก</th>
                      <th className="px-3 py-2.5 text-right">เบิก/ยืม</th>
                      <th className="px-3 py-2.5 text-right">มูลค่า (บาท)</th>
                      <th className="px-3 py-2.5">สถานะคืน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {passbookData.ledger.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-8 text-center text-stone-500"
                        >
                          ยังไม่มีประวัติธุรกรรมในสมุดบัญชี
                        </td>
                      </tr>
                    ) : (
                      passbookData.ledger.map((row) => (
                        <tr
                          key={row.id}
                          className={row.isVoided ? 'opacity-55 bg-stone-50/70' : undefined}
                        >
                          <td className="px-3 py-2.5 tabular-nums">
                            <p className="font-medium text-stone-900">
                              {formatThaiDate(row.date)}
                            </p>
                            <p className="font-mono text-[11px] text-stone-400">
                              {row.receiptNo}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className={`font-medium text-stone-800 ${row.isVoided ? 'line-through' : ''}`}>
                              {row.desc}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {row.productName}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium text-emerald-800 tabular-nums">
                            {row.inKg > 0 ? `+${row.inKg.toFixed(1)} กก.` : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium text-amber-800 tabular-nums">
                            {row.outKg > 0 ? `-${row.outKg.toFixed(1)} กก.` : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-stone-900 tabular-nums">
                            {row.isVoided ? '-' : formatBaht(row.amountBaht)}
                          </td>
                          <td className={`px-3 py-2.5 ${row.isVoided ? 'text-red-700 font-medium' : 'text-stone-600'}`}>
                            {row.statusNote}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-stone-700">
                {data.members.length === 0
                  ? 'ยังไม่มีข้อมูลสมาชิกในธนาคารไหม'
                  : 'กรุณาเลือกสมาชิกจากรายชื่อด้านซ้าย'}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {data.members.length === 0
                  ? 'เมื่อขึ้นทะเบียนสมาชิกแล้ว สมุดบัญชี บัตรสมาชิก QR และยอดรับฝาก-ยืมจะแสดงที่นี่'
                  : 'คลิกที่รายชื่อสมาชิกเพื่อเปิดดูสมุดบัญชีและบัตรประจำตัว'}
              </p>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Add Member Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-lg rounded-xl border border-[#E6DEC8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] pb-3">
              <h3 className="text-base font-semibold text-stone-900">
                ขึ้นทะเบียนสมาชิก / เกษตรกร / กลุ่มทอผ้าใหม่
              </h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:text-stone-700"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMember} className="mt-4 space-y-3">
              {/* Thai ID Card OCR Auto-Fill Box */}
              <div className="rounded-2xl border border-[#D4B98C] bg-[#FCF9F2] p-3.5">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-[#F4D58D]">
                      <IdCard className="h-4.5 w-4.5" />
                    </div>
                    <div className="text-xs">
                      <p className="font-semibold text-[#1B365D]">
                        อ่านข้อมูลจากภาพบัตรประชาชนอัตโนมัติ
                      </p>
                      <p className="text-[11px] text-stone-600">
                        ดึงคำนำหน้า ชื่อ นามสกุล เลขบัตร และที่อยู่มาเติมลงฟอร์มทันที (ไม่เก็บรูปบัตรไว้ในระบบ)
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <label
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#142947] ${
                        isScanningIdCard ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      {isScanningIdCard ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F4D58D]" />
                      ) : (
                        <Camera className="h-3.5 w-3.5 text-[#F4D58D]" />
                      )}
                      <span>{isScanningIdCard ? 'กำลังอ่าน...' : 'ถ่ายรูปบัตร'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={isScanningIdCard}
                        onChange={handleScanIdCardFile}
                        className="hidden"
                      />
                    </label>
                    <label
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1B365D] hover:bg-stone-50 ${
                        isScanningIdCard ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5 text-[#B87A14]" />
                      <span>เลือกไฟล์ภาพ</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isScanningIdCard}
                        onChange={handleScanIdCardFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                {idCardOcrMessage && (
                  <div
                    className={`mt-2.5 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                      idCardOcrMessage.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : idCardOcrMessage.type === 'warning'
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {idCardOcrMessage.type === 'success' ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{idCardOcrMessage.text}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-[#E6DEC8] bg-[#FCF9F2] p-3">
                <div className="h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-[#D4B98C] bg-white flex items-center justify-center">
                  {newMemberPhotoUrl ? (
                    <img
                      src={newMemberPhotoUrl}
                      alt="รูปสมาชิกใหม่"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserIcon className="h-6 w-6 text-[#1B365D]/35" />
                  )}
                </div>
                <div className="flex-1 text-xs">
                  <p className="font-medium text-[#1B365D]">รูปถ่ายประจำตัวสมาชิก (ไม่บังคับ)</p>
                  <p className="text-[11px] text-stone-500">
                    ระบบจะย่อขนาดอัตโนมัติเพื่อบันทึกลง Google Sheet และใช้แสดงทุกเครื่อง
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D9CEB8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B365D] hover:bg-stone-50">
                      <Camera className="h-3 w-3 text-[#B87A14]" />
                      <span>{newMemberPhotoUrl ? 'เปลี่ยนรูป' : 'เลือกรูปภาพ'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isCompressingPhoto}
                        onChange={handleNewMemberPhotoChange}
                        className="hidden"
                      />
                    </label>
                    {newMemberPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setNewMemberPhotoUrl(undefined)}
                        className="text-[11px] text-stone-500 hover:text-red-700 underline"
                      >
                        ลบรูป
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-stone-700">
                    คำนำหน้า
                  </label>
                  <input
                    type="text"
                    list="thai-name-prefixes"
                    value={namePrefix}
                    onChange={(e) => setNamePrefix(e.target.value)}
                    placeholder="นาง / นาย"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-2.5 text-sm"
                  />
                  <datalist id="thai-name-prefixes">
                    <option value="นาย" />
                    <option value="นาง" />
                    <option value="นางสาว" />
                    <option value="เด็กชาย" />
                    <option value="เด็กหญิง" />
                    <option value="กลุ่มทอผ้า" />
                  </datalist>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-stone-700">
                    ชื่อ / ชื่อกลุ่ม
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="สมพร"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-stone-700">
                    นามสกุล
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="ใจดี"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-2.5 text-sm"
                  />
                </div>
              </div>
              {combinedNewFullName && (
                <p className="-mt-1 text-[11px] text-stone-500">
                  ชื่อที่จะบันทึกในระบบ:{' '}
                  <span className="font-medium text-[#1B365D]">
                    {combinedNewFullName}
                  </span>
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เลขบัตรประจำตัวประชาชน (13 หลัก)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={13}
                    value={nationalId}
                    onChange={(e) =>
                      setNationalId(e.target.value.replace(/\D/g, '').slice(0, 13))
                    }
                    placeholder="3410100xxxxxx"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm"
                  />
                  {nationalId.length === 13 && (
                    <p
                      className={`mt-1 text-[10px] ${
                        isValidThaiNationalId(nationalId)
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {isValidThaiNationalId(nationalId)
                        ? 'เลขบัตร 13 หลักถูกต้องตามรูปแบบ'
                        : 'เลขบัตรไม่ตรงสูตรตรวจสอบ กรุณาตรวจทานตัวเลขอีกครั้ง'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เบอร์ติดต่อ
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08x-xxx-xxxx"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    หมู่บ้าน
                  </label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    ตำบล
                  </label>
                  <input
                    type="text"
                    value={subDistrict}
                    onChange={(e) => setSubDistrict(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    อำเภอ
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    จังหวัด
                  </label>
                  <input
                    type="text"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    placeholder="เช่น จ.หนองบัวลำภู"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    รหัสไปรษณีย์
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="เช่น 39170"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    บทบาทในธนาคารไหม
                  </label>
                  <select
                    value={memberRole}
                    onChange={(e) =>
                      setMemberRole(e.target.value as MemberRole)
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="ผู้ผลิตเส้นไหม">ผู้ผลิตเส้นไหม</option>
                    <option value="ผู้รับซื้อ-ผู้ทอ">ผู้รับซื้อ-ผู้ทอ</option>
                    <option value="ทั้งสองอย่าง">ทั้งสองอย่าง</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    สังกัดกลุ่มวิสาหกิจชุมชน
                  </label>
                  <input
                    type="text"
                    value={communityGroup}
                    onChange={(e) => setCommunityGroup(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-xs"
                  />
                </div>
              </div>

              {/* Optional immediate Login account creation */}
              <div className="rounded-xl border border-[#E6DEC8] bg-[#FCF9F2] p-3.5 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#1B365D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createLoginNow}
                    onChange={(e) => setCreateLoginNow(e.target.checked)}
                    className="h-4 w-4 rounded border-stone-300 accent-[#1B365D]"
                  />
                  <KeyRound className="h-3.5 w-3.5 text-[#B87A14]" />
                  <span>สร้างบัญชีเข้าสู่ระบบให้สมาชิกทันที (ไม่บังคับ)</span>
                </label>

                {createLoginNow && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-stone-700">
                        ชื่อผู้ใช้ (Username)
                      </label>
                      <input
                        type="text"
                        value={newLoginUsername}
                        onChange={(e) => setNewLoginUsername(e.target.value)}
                        placeholder="เช่น whs-001"
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-stone-700">
                        รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัว)
                      </label>
                      <input
                        type="password"
                        value={newLoginPassword}
                        onChange={(e) => setNewLoginPassword(e.target.value)}
                        placeholder="อย่างน้อย 6 ตัวอักษร"
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-[#D9CEB8] bg-white px-2.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {addFormError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {addFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white"
                >
                  บันทึกข้อมูลสมาชิก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Member Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-lg rounded-xl border border-[#E6DEC8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E6DEC8] pb-3">
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  แก้ไขข้อมูลสมาชิก ({editingMember.memberCode})
                </h3>
                <p className="text-[11px] text-stone-500">
                  ปรับปรุงข้อมูลพื้นฐาน บทบาท และสถานะการใช้งาน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmEditMember} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  ชื่อ-นามสกุล หรือ ชื่อกลุ่มทอผ้า
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เลขบัตรประจำตัวประชาชน (13 หลัก)
                  </label>
                  <input
                    type="text"
                    maxLength={13}
                    value={editNationalId}
                    onChange={(e) => setEditNationalId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    เบอร์ติดต่อ
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700">หมู่บ้าน</label>
                  <input
                    type="text"
                    value={editVillage}
                    onChange={(e) => setEditVillage(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">ตำบล</label>
                  <input
                    type="text"
                    value={editSubDistrict}
                    onChange={(e) => setEditSubDistrict(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">อำเภอ</label>
                  <input
                    type="text"
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">จังหวัด</label>
                  <input
                    type="text"
                    value={editProvince}
                    onChange={(e) => setEditProvince(e.target.value)}
                    placeholder="เช่น จ.อุดรธานี"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">รหัสไปรษณีย์</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={editPostalCode}
                    onChange={(e) => setEditPostalCode(e.target.value)}
                    placeholder="เช่น 41000"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700">บทบาท</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as MemberRole)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="ผู้ผลิตเส้นไหม">ผู้ผลิตเส้นไหม</option>
                    <option value="ผู้รับซื้อ-ผู้ทอ">ผู้รับซื้อ-ผู้ทอ</option>
                    <option value="ทั้งสองอย่าง">ทั้งสองอย่าง</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700">สถานะสมาชิก</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as Member['status'])}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="ใช้งาน">ใช้งาน</option>
                    <option value="ระงับชั่วคราว">ระงับชั่วคราว</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700">สังกัดกลุ่ม</label>
                <input
                  type="text"
                  value={editGroup}
                  onChange={(e) => setEditGroup(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-3 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#1B365D] px-5 py-2 text-xs font-medium text-white hover:bg-[#142947]"
                >
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Member ID Card Modal (Front & Back) */}
      <MemberIdCardModal
        member={idCardMember}
        bankProfile={bp}
        canViewFullNationalId={userRole === 'COMMITTEE'}
        canEditPhoto={userRole === 'COMMITTEE'}
        onSaveMemberPhoto={onUpdateMemberPhoto}
        onClose={() => setIdCardMember(null)}
      />

      {/* Member Passbook Print & Export Modal */}
      <PassbookPrintModal
        isOpen={isPassbookPrintOpen}
        member={activeMember || null}
        bankProfile={bp}
        showFullNationalId={userRole === 'COMMITTEE' && showFullNid}
        passbookData={passbookData}
        onClose={() => setIsPassbookPrintOpen(false)}
      />
    </div>
  );
};
