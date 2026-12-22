import { useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, Compass, GraduationCap, Globe2, Menu, Search, Sparkles, UserRound, X, CalendarDays } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { PhotoCredit, photoOf } from '../ui/ScholarshipImage';
import './landing.css';

const SCHOLARSHIPS = [
  { name: 'Erasmus Mundus', region: 'Châu Âu', subtitle: 'Joint Masters', color: 'blue', description: 'Khám phá chương trình thạc sĩ liên kết tại các trường đại học châu Âu.', url: 'https://erasmus-plus.ec.europa.eu' },
  { name: 'DAAD Scholarships', region: 'Đức', subtitle: 'Study & Research', color: 'gold', description: 'Tìm hiểu cơ hội học tập và nghiên cứu tại Đức cùng DAAD.', url: 'https://www.daad.de' },
  { name: 'Gates Cambridge', region: 'Vương quốc Anh', subtitle: 'Postgraduate Study', color: 'green', description: 'Khám phá học bổng sau đại học tại Đại học Cambridge.', url: 'https://www.gatescambridge.org' },
];
const STEPS = [
  { icon: UserRound, title: 'Tạo hồ sơ của bạn', text: 'Thêm thông tin học tập, thành tích và mục tiêu du học để bắt đầu hành trình.' },
  { icon: Search, title: 'Tìm học bổng phù hợp', text: 'Đối chiếu hồ sơ với từng điều kiện để biết bạn đã đạt gì và cần chuẩn bị thêm gì.' },
  { icon: CalendarDays, title: 'Sẵn sàng ứng tuyển', text: 'Lưu học bổng quan tâm, chuẩn bị tài liệu và theo dõi các mốc thời gian quan trọng.' },
];
const INFO: Record<string, { title: string; text: string }> = {
  resources: { title: 'Scholarship Resources', text: 'Bắt đầu bằng việc xác định ngành học và quốc gia mong muốn. Chuẩn bị bảng điểm, chứng chỉ ngoại ngữ, CV, bài luận và thư giới thiệu theo yêu cầu của từng chương trình. Luôn đối chiếu điều kiện và hạn nộp trên website chính thức của học bổng.' },
  contact: { title: 'Contact', text: 'Thông tin liên hệ chính thức của ScholarLens đang được cập nhật. Nếu có câu hỏi về một học bổng, bạn có thể truy cập website chính thức qua các thẻ học bổng trên trang này để liên hệ đơn vị cấp học bổng.' },
  privacy: { title: 'Privacy Policy', text: 'Chính sách quyền riêng tư chính thức đang được hoàn thiện. Trang giới thiệu này chưa cung cấp bản chính sách đầy đủ về việc xử lý và lưu trữ dữ liệu cá nhân.' },
  terms: { title: 'Terms of Service', text: 'Điều khoản sử dụng chính thức đang được hoàn thiện. Thông tin học bổng trên ScholarLens mang tính tham khảo. Kết quả đối chiếu điều kiện không bảo đảm trúng tuyển; quyết định thuộc về đơn vị cấp học bổng.' },
};
function Brand() {
  return <a href="#home" className="sl-brand" aria-label="ScholarLens Home"><Logo className="sl-brand-icon" />ScholarLens<span className="sl-brand-dot">.</span></a>;
}
export function LandingView({ onStart, onRegister }: { onStart: () => void; onRegister: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [info, setInfo] = useState(INFO.resources);
  const dialog = useRef<HTMLDialogElement>(null);
  const openInfo = (key: string) => { setInfo(INFO[key]); dialog.current?.showModal(); };
  return (
    <div className="sl-landing" id="home">
      <a className="sl-skip" href="#main-content">Đến nội dung chính</a>
      <header className="sl-header">
        <div className="sl-container sl-header-inner">
          <Brand />
          <button className="sl-menu-toggle" aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={menuOpen} aria-controls="landing-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
          <nav id="landing-navigation" aria-label="Main navigation" className={`sl-nav ${menuOpen ? 'is-open' : ''}`}>
            <a href="#home" onClick={() => setMenuOpen(false)}>Home</a><a href="#scholarships" onClick={() => setMenuOpen(false)}>Scholarships</a><a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a><a href="#about" onClick={() => setMenuOpen(false)}>About us</a>
            <div className="sl-nav-actions"><button onClick={onStart} className="sl-login">Login</button><button onClick={onRegister} className="sl-button sl-button-dark">Get Started <ArrowUpRight size={16} /></button></div>
          </nav>
        </div>
      </header>
      <main id="main-content">
        <section className="sl-hero">
          <div className="sl-container sl-hero-grid">
            <div className="sl-hero-copy">
              <p className="sl-eyebrow"><span /> YOUR NEXT CHAPTER STARTS HERE</p>
              <h1>Cơ hội lớn.<br />Khởi đầu từ một<br /><em>học bổng phù hợp.</em></h1>
              <p className="sl-intro">Khám phá học bổng, hiểu rõ điều kiện và chuẩn bị hồ sơ cùng ScholarLens. Một nơi để bắt đầu hành trình du học của riêng bạn.</p>
              <div className="sl-hero-actions"><a href="#scholarships" className="sl-button sl-button-dark">Explore Scholarships <ArrowRight size={18} /></a><button className="sl-button sl-button-outline" onClick={onRegister}>Get Started <ArrowUpRight size={17} /></button></div>
              <p className="sl-hero-note"><Check size={16} /> Hiểu hồ sơ của mình. Chủ động với tương lai.</p>
            </div>
            <div className="sl-hero-art" aria-label="Minh họa hành trình tìm học bổng">
              <div className="sl-orbit sl-orbit-one" /><div className="sl-orbit sl-orbit-two" />
              <span className="sl-art-star"><Sparkles size={32} /></span>
              <div className="sl-passport"><div className="sl-passport-top"><GraduationCap size={28} /><span>YOUR OPPORTUNITY PASSPORT</span></div><Globe2 className="sl-globe" strokeWidth={0.7} /><p>A world of possibilities.<br /><em>One journey. Yours.</em></p><div className="sl-passport-bottom"><span>SCHOLARLENS</span><ArrowUpRight size={23} /></div></div>
              <div className="sl-float sl-float-top"><span className="sl-small-icon"><Compass size={20} /></span><div><strong>Khám phá không giới hạn</strong><small>Tìm điểm đến tiếp theo của bạn</small></div></div>
              <div className="sl-float sl-float-bottom"><span className="sl-small-icon green"><Check size={21} /></span><div><strong>Rõ điều kiện. Vững bước đi.</strong><small>Chuẩn bị cho cơ hội phù hợp</small></div></div>
              <span className="sl-art-caption">THE FUTURE IS OPEN.</span>
            </div>
          </div>
          <div className="sl-container sl-hero-bottom"><span>ĐƯA ƯỚC MƠ ĐI XA HƠN</span><a href="#scholarships">Khám phá cùng ScholarLens <ArrowDown size={15} /></a></div>
        </section>
        <section id="scholarships" className="sl-section sl-container">
          <div className="sl-section-head"><div><p className="sl-eyebrow">EXPLORE OPPORTUNITIES</p><h2>Featured Scholarships<span>.</span></h2><p>Những chương trình nổi bật cho hành trình tiếp theo của bạn.</p></div><a href="#how-it-works" className="sl-text-link">Bắt đầu từ đâu? <ArrowRight size={17} /></a></div>
          <div className="sl-scholarships">{SCHOLARSHIPS.map((scholarship) => <article className="sl-scholarship" key={scholarship.name}><div className={`sl-card-banner ${scholarship.color}`}><img src={photoOf(scholarship)?.src} alt="" loading="lazy" className="sl-card-photo" style={{ objectPosition: photoOf(scholarship)?.position }} onError={(event) => { event.currentTarget.hidden = true; }} /><span className="sl-region"><Globe2 size={13} />{scholarship.region}</span></div><div className="sl-card-body"><p className="sl-card-label">{scholarship.subtitle}</p><h3>{scholarship.name}</h3><p>{scholarship.description}</p><a href={scholarship.url} target="_blank" rel="noopener noreferrer" aria-label={`Website chính thức ${scholarship.name} (mở tab mới)`}>Website chính thức <ArrowUpRight size={18} /></a></div></article>)}</div>
          <p className="sl-source-note">Điều kiện và thời gian ứng tuyển có thể thay đổi. Xem thông tin mới nhất tại website của từng chương trình.<br />{SCHOLARSHIPS.map((item, index) => <span key={item.name}>{index > 0 && ' · '}<PhotoCredit scholarship={item} /></span>)}</p>
        </section>
        <section id="how-it-works" className="sl-how"><div className="sl-container"><div className="sl-centered"><p className="sl-eyebrow">A CLEAR PATH FORWARD</p><h2>Từng bước đến gần ước mơ<span>.</span></h2><p>Không cần biết hết mọi thứ. Chỉ cần biết bước tiếp theo.</p></div><ol className="sl-steps">{STEPS.map(({ icon: Icon, title, text }, index) => <li key={title}><div className="sl-step-top"><span className="sl-step-icon"><Icon size={25} /></span><span className="sl-step-number">0{index + 1}</span></div><h3>{title}</h3><p>{text}</p></li>)}</ol><div className="sl-centered"><button onClick={onRegister} className="sl-button sl-button-dark">Get Started <ArrowRight size={17} /></button></div></div></section>
        <section id="about" className="sl-container sl-about"><div><p className="sl-eyebrow">ABOUT SCHOLARLENS</p><h2>Ước mơ của bạn.<br />Một hướng đi rõ ràng hơn.</h2></div><div><BookOpen size={30} strokeWidth={1.3} /><p>ScholarLens giúp bạn kết nối mục tiêu học tập với các cơ hội học bổng. Từ tìm hiểu điều kiện, đối chiếu hồ sơ đến theo dõi hạn nộp, mỗi bước đều giúp bạn chuẩn bị chủ động hơn.</p><a href="#how-it-works" className="sl-text-link">Tìm hiểu cách hoạt động <ArrowRight size={17} /></a></div></section>
      </main>
      <footer className="sl-footer"><div className="sl-container"><div className="sl-footer-grid"><div className="sl-footer-brand"><Brand /><p>Nhìn rõ cơ hội.<br />Tự tin viết tiếp hành trình học tập.</p></div><div><h3>Navigation</h3><a href="#home">Home</a><a href="#scholarships">Scholarships</a><a href="#how-it-works">How it works</a></div><div><h3>Scholarship Resources</h3><a href="#scholarships">Featured Scholarships</a><button onClick={() => openInfo('resources')}>Hướng dẫn chuẩn bị hồ sơ</button><button onClick={onRegister}>Tạo hồ sơ của bạn</button></div><div><h3>About Us</h3><a href="#about">Về ScholarLens</a><button onClick={() => openInfo('contact')}>Contact</button></div></div><div className="sl-footer-bottom"><p>© {new Date().getFullYear()} ScholarLens. All rights reserved.</p><div><button onClick={() => openInfo('privacy')}>Privacy Policy</button><button onClick={() => openInfo('terms')}>Terms of Service</button></div></div></div></footer>
      <dialog ref={dialog} className="sl-dialog" aria-labelledby="landing-dialog-title" onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}><div className="sl-dialog-content"><button className="sl-dialog-close" aria-label="Đóng" onClick={() => dialog.current?.close()}><X size={22} /></button><h2 id="landing-dialog-title">{info.title}</h2><p>{info.text}</p><button className="sl-button sl-button-dark" onClick={() => dialog.current?.close()}>Đã hiểu</button></div></dialog>
    </div>
  );
}