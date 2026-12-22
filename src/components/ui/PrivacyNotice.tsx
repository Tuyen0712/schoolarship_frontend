import { ShieldCheck } from 'lucide-react';
export function PrivacyNotice() {
  return <aside className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900"><h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-5 w-5 shrink-0" /> Cam kết bảo mật thông tin</h3><p className="mt-2 text-sm leading-relaxed">ScholarLens cam kết không công khai, bán hoặc tiết lộ thông tin cá nhân và tài liệu của bạn cho bên không có thẩm quyền. Tài liệu được sử dụng để xử lý hồ sơ và hỗ trợ đối chiếu điều kiện học bổng theo yêu cầu của bạn.</p></aside>;
}