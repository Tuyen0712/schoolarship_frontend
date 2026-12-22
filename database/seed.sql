-- ============================================================================
-- ScholarLens — Sample Seed Data (matches src/data/initialData.ts)
-- Run AFTER schema.sql
-- ============================================================================

-- 1. Student Profile
INSERT INTO student_profiles (
  id, full_name, email, nationality, university, major, graduation_year,
  target_degree, gpa, gpa_scale, ielts, gre, work_experience_years,
  research_months, funding_preference, target_fields, preferred_countries,
  research_keywords, bio
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Nguyễn Minh Anh',
  'minhanh.nguyen@hust.edu.vn',
  'Việt Nam',
  'Đại học Bách khoa Hà Nội (HUST)',
  'Khoa học Dữ liệu & Trí tuệ Nhân tạo',
  2025,
  'Thạc sĩ',
  3.78,
  4.00,
  7.5,
  324,
  1.8,
  14,
  'Toàn phần',
  ARRAY['Machine Learning', 'Data Science', 'Public Policy & AI', 'Computational Health'],
  ARRAY['Vương quốc Anh', 'Đức', 'Liên minh Châu Âu', 'Hoa Kỳ', 'Nhật Bản', 'Úc'],
  ARRAY['Clinical NLP', 'Explainable AI', 'Low-resource Vietnamese', 'Fairness'],
  'Sinh viên tốt nghiệp loại Xuất sắc chuyên ngành Khoa học Dữ liệu. Tập trung nghiên cứu ứng dụng Explainable AI trong y tế công cộng và xử lý ngôn ngữ tự nhiên cho tiếng Việt.'
);

-- 2. Academic Achievements
INSERT INTO academic_achievements (profile_id, type, title, organization, year, note) VALUES
('11111111-1111-1111-1111-111111111111', 'publication',
 'Đồng tác giả: Lightweight Vietnamese Clinical Entity Extraction',
 'Hội nghị RIVF International Conference (IEEE)', '2025',
 'Best Student Paper Shortlist · DOI đã xác minh'),
('11111111-1111-1111-1111-111111111111', 'award',
 'Giải Nhất Nghiên cứu Khoa học Sinh viên Toàn quốc',
 'Bộ Giáo dục và Đào tạo', '2024',
 'Đề tài hệ thống dự báo sớm nguy cơ quá tải bệnh viện tuyến tỉnh'),
('11111111-1111-1111-1111-111111111111', 'leadership',
 'Trưởng ban Học thuật – CLB AI Research Hanoi',
 'HUST AI Lab', '2023–2025',
 'Điều phối 45 thành viên và 6 seminar nghiên cứu/năm');

-- 3. Scholarships
INSERT INTO scholarships (
  id, code, name, organization, country, region, degree_levels,
  funding_type, funding_value, stipend_monthly, deadline, cycle,
  fields, required_docs, summary, official_url, acceptance_rate,
  median_gpa, median_ielts, agent_confidence
) VALUES
(
  '22222222-0001-0000-0000-000000000001', 'EMJM',
  'Erasmus Mundus Joint Master (Data & AI)',
  'European Commission (EACEA)', 'Liên minh Châu Âu', 'Châu Âu',
  ARRAY['Thạc sĩ']::degree_level[], 'Toàn phần', '€33,600 / 2 năm', '€1,400 / tháng',
  '2027-01-12', '2027–2029',
  ARRAY['Machine Learning', 'Data Science', 'Computational Health'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay','Thư giới thiệu']::document_category[],
  'Chương trình thạc sĩ liên kết giữa 3 đại học hàng đầu châu Âu (Pháp, Đức, Ý), tài trợ toàn bộ học phí, sinh hoạt phí và bảo hiểm.',
  'https://erasmus-plus.ec.europa.eu', '4.8%', 3.65, 7.0, 95
),
(
  '22222222-0002-0000-0000-000000000002', 'DAAD',
  'DAAD Helmut-Schmidt & STEM Master',
  'German Academic Exchange Service', 'Đức', 'Châu Âu',
  ARRAY['Thạc sĩ']::degree_level[], 'Toàn phần', '€22,400 / 2 năm', '€934 / tháng',
  '2027-01-03', '2027–2029',
  ARRAY['Data Science', 'Public Policy & AI', 'Machine Learning'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay','Thư giới thiệu']::document_category[],
  'Học bổng chính phủ Đức hỗ trợ sinh viên xuất sắc theo học Thạc sĩ tại các trường đại học công lập Đức kèm trợ cấp bảo hiểm và vé máy bay.',
  'https://www.daad.de', '8.2%', 3.55, 6.5, 93
),
(
  '22222222-0003-0000-0000-000000000003', 'GATE',
  'Gates Cambridge Scholarship',
  'University of Cambridge', 'Vương quốc Anh', 'Châu Âu',
  ARRAY['Thạc sĩ','Tiến sĩ']::degree_level[], 'Toàn phần', '£68,000 / năm', '£1,750 / tháng',
  '2027-01-24', '2027–2028',
  ARRAY['Machine Learning', 'Computational Health', 'Data Science'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay','Thư giới thiệu']::document_category[],
  'Học bổng toàn phần danh giá bậc nhất tại Đại học Cambridge dành cho ứng viên quốc tế có năng lực trí tuệ vượt trội và tiềm năng lãnh đạo.',
  'https://www.gatescambridge.org', '1.2%', 3.88, 7.5, 91
),
(
  '22222222-0004-0000-0000-000000000004', 'FULB',
  'Fulbright Vietnamese Student Program',
  'U.S. Department of State', 'Hoa Kỳ', 'Bắc Mỹ',
  ARRAY['Thạc sĩ']::degree_level[], 'Toàn phần', '$95,000 / 2 năm', '$2,100 / tháng',
  '2027-02-18', '2027–2029',
  ARRAY['Public Policy & AI', 'Data Science', 'Machine Learning', 'Computational Health'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay','Thư giới thiệu']::document_category[],
  'Học bổng thạc sĩ toàn phần của Chính phủ Hoa Kỳ dành cho công dân Việt Nam có tối thiểu 2 năm kinh nghiệm làm việc sau tốt nghiệp.',
  'https://vn.usembassy.gov/fulbright', '5.5%', 3.50, 7.0, 96
),
(
  '22222222-0005-0000-0000-000000000005', 'CHEV',
  'Chevening Scholarship (UK Foreign Office)',
  'FCDO UK Government', 'Vương quốc Anh', 'Châu Âu',
  ARRAY['Thạc sĩ']::degree_level[], 'Toàn phần', '£48,000 / năm', '£1,350 / tháng',
  '2027-03-04', '2027–2028',
  ARRAY['Public Policy & AI', 'Data Science'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay','Thư giới thiệu']::document_category[],
  'Học bổng chính phủ Anh dành cho các nhà lãnh đạo tương lai theo học bậc Thạc sĩ 1 năm tại bất kỳ đại học Anh Quốc nào.',
  'https://www.chevening.org', '2.9%', 3.45, 7.0, 94
),
(
  '22222222-0006-0000-0000-000000000006', 'MEXT',
  'MEXT Research Student Scholarship',
  'MEXT Japan / Embassy Track', 'Nhật Bản', 'Châu Á',
  ARRAY['Thạc sĩ','Tiến sĩ']::degree_level[], 'Toàn phần', '¥4,800,000 / 2 năm', '¥144,000 / tháng',
  '2027-04-15', '2027–2029',
  ARRAY['Machine Learning', 'Data Science', 'Computational Health'],
  ARRAY['Bảng điểm','CV / Resume','SOP / Essay']::document_category[],
  'Học bổng Chính phủ Nhật Bản theo diện nghiên cứu sinh (Research Student), không yêu cầu bắt buộc kinh nghiệm làm việc sau đại học.',
  'https://www.vn.emb-japan.go.jp', '11.0%', 3.45, 6.5, 90
),
(
  '22222222-0007-0000-0000-000000000007', 'EIFF',
  'France Excellence Eiffel Scholarship',
  'Campus France / Ministry for Europe', 'Pháp', 'Châu Âu',
  ARRAY['Thạc sĩ','Tiến sĩ']::degree_level[], 'Bán phần', '€1,181 / tháng + đi lại', '€1,181 / tháng',
  '2027-01-08', '2027–2028',
  ARRAY['Machine Learning', 'Data Science'],
  ARRAY['Bảng điểm','CV / Resume','Thư giới thiệu']::document_category[],
  'Học bổng xuất sắc của Bộ Ngoại giao Pháp dành cho sinh viên quốc tế được các trường Đại học/Grandes Écoles tại Pháp đề cử trực tiếp.',
  'https://www.campusfrance.org/eiffel', '14.5%', 3.60, 6.5, 92
),
(
  '22222222-0008-0000-0000-000000000008', 'AAS',
  'Australia Awards Scholarships',
  'DFAT Australian Government', 'Úc', 'Châu Đại Dương',
  ARRAY['Thạc sĩ']::degree_level[], 'Toàn phần', 'AUD $115,000 / 2 năm', 'AUD $2,850 / tháng',
  '2027-04-30', '2027–2029',
  ARRAY['Public Policy & AI', 'Computational Health', 'Data Science'],
  ARRAY['Bảng điểm','Chứng chỉ','CV / Resume','SOP / Essay']::document_category[],
  'Học bổng phát triển toàn phần của Chính phủ Úc ưu tiên các lĩnh vực y tế, chuyển đổi số và chính sách công phục vụ phát triển bền vững tại Việt Nam.',
  'https://australiaawardsvietnam.org', '7.4%', 3.35, 6.5, 89
);

-- 4. Student Scholarship Tracking (Bookmark & Kanban Stage)
INSERT INTO student_scholarship_tracking (profile_id, scholarship_id, bookmarked, stage) VALUES
('11111111-1111-1111-1111-111111111111', '22222222-0001-0000-0000-000000000001', TRUE,  'reviewing'),
('11111111-1111-1111-1111-111111111111', '22222222-0002-0000-0000-000000000002', TRUE,  'preparing'),
('11111111-1111-1111-1111-111111111111', '22222222-0003-0000-0000-000000000003', TRUE,  'preparing'),
('11111111-1111-1111-1111-111111111111', '22222222-0004-0000-0000-000000000004', FALSE, 'not_started'),
('11111111-1111-1111-1111-111111111111', '22222222-0005-0000-0000-000000000005', FALSE, 'not_started'),
('11111111-1111-1111-1111-111111111111', '22222222-0006-0000-0000-000000000006', FALSE, 'not_started'),
('11111111-1111-1111-1111-111111111111', '22222222-0007-0000-0000-000000000007', TRUE,  'reviewing'),
('11111111-1111-1111-1111-111111111111', '22222222-0008-0000-0000-000000000008', FALSE, 'not_started');

-- 5. Documents
INSERT INTO documents (
  id, profile_id, name, category, size_bytes, mime_type, scan_status,
  confidence, extracted_summary, extracted_quote, uploaded_at
) VALUES
(
  '33333333-0001-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
  'Bang_diem_chinh_thuc_HUST_2025.pdf', 'Bảng điểm', 1428000, 'application/pdf',
  'verified', 98,
  'Xác thực GPA tích lũy 3.78/4.00 (loại Xuất sắc), 134 tín chỉ hoàn thành.',
  'Cumulative Grade Point Average (CGPA): 3.78 / 4.00 — Classification: Excellent (Xuất sắc).',
  '2026-11-28T09:15:00Z'
),
(
  '33333333-0002-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
  'IELTS_Academic_TRF_2026.pdf', 'Chứng chỉ', 842500, 'application/pdf',
  'verified', 99,
  'Overall Band 7.5 (L 8.0, R 8.0, W 7.0, S 7.0). Còn hiệu lực đến 05/2028.',
  'Overall Band Score: 7.5 — CEFR Level: C1. Test date valid for 24 months from issuance.',
  '2026-12-02T14:30:00Z'
),
(
  '33333333-0003-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
  'Academic_CV_NguyenMinhAnh_v4.pdf', 'CV / Resume', 512000, 'application/pdf',
  'verified', 94,
  '2 trang chuẩn học thuật Europass/US. 1 bài báo IEEE, 14 tháng nghiên cứu tại HUST AI Lab.',
  'Research Assistant, HUST AI Lab (2024–2025) · 14 months continuous computational health research.',
  '2026-12-05T10:42:00Z'
),
(
  '33333333-0004-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
  'Statement_of_Purpose_Draft_AI_Health.docx', 'SOP / Essay', 248000,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'needs_review', 82,
  'Bản thảo 1.150 từ về định hướng Explainable AI trong y tế. Cần bổ sung số liệu tác động xã hội.',
  'My long-term objective is to bridge interpretable machine learning with provincial public health clinics in Vietnam.',
  '2026-12-10T16:05:00Z'
),
(
  '33333333-0005-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111',
  'LoR_Prof_TranDucMinh_Signed.pdf', 'Thư giới thiệu', 635000, 'application/pdf',
  'verified', 96,
  'Thư giới thiệu học thuật #1 từ PGS.TS Trần Đức Minh (GVHD khóa luận).',
  'Minh Anh ranks in the top 3% of undergraduate researchers I have supervised over the past decade.',
  '2026-12-12T08:20:00Z'
),
(
  '33333333-0006-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111',
  'GRE_Score_Report_324.pdf', 'Chứng chỉ', 418000, 'application/pdf',
  'verified', 97,
  'GRE General Test: Quant 167, Verbal 157, Analytical Writing 4.5.',
  'Quantitative Reasoning: 167 / 170 · Verbal Reasoning: 157 / 170 · Analytical Writing: 4.5 / 6.0.',
  '2026-12-14T11:10:00Z'
);

-- 6. Document <-> Scholarship Links
INSERT INTO document_scholarship_links (document_id, scholarship_id) VALUES
('33333333-0001-0000-0000-000000000001', '22222222-0001-0000-0000-000000000001'),
('33333333-0001-0000-0000-000000000001', '22222222-0002-0000-0000-000000000002'),
('33333333-0001-0000-0000-000000000001', '22222222-0003-0000-0000-000000000003'),
('33333333-0001-0000-0000-000000000001', '22222222-0006-0000-0000-000000000006'),
('33333333-0001-0000-0000-000000000001', '22222222-0007-0000-0000-000000000007'),
('33333333-0002-0000-0000-000000000002', '22222222-0001-0000-0000-000000000001'),
('33333333-0002-0000-0000-000000000002', '22222222-0003-0000-0000-000000000003'),
('33333333-0002-0000-0000-000000000002', '22222222-0004-0000-0000-000000000004'),
('33333333-0002-0000-0000-000000000002', '22222222-0005-0000-0000-000000000005'),
('33333333-0002-0000-0000-000000000002', '22222222-0008-0000-0000-000000000008'),
('33333333-0003-0000-0000-000000000003', '22222222-0001-0000-0000-000000000001'),
('33333333-0003-0000-0000-000000000003', '22222222-0002-0000-0000-000000000002'),
('33333333-0003-0000-0000-000000000003', '22222222-0003-0000-0000-000000000003'),
('33333333-0003-0000-0000-000000000003', '22222222-0004-0000-0000-000000000004'),
('33333333-0003-0000-0000-000000000003', '22222222-0005-0000-0000-000000000005'),
('33333333-0003-0000-0000-000000000003', '22222222-0007-0000-0000-000000000007'),
('33333333-0004-0000-0000-000000000004', '22222222-0001-0000-0000-000000000001'),
('33333333-0004-0000-0000-000000000004', '22222222-0002-0000-0000-000000000002'),
('33333333-0004-0000-0000-000000000004', '22222222-0004-0000-0000-000000000004'),
('33333333-0005-0000-0000-000000000005', '22222222-0001-0000-0000-000000000001'),
('33333333-0005-0000-0000-000000000005', '22222222-0002-0000-0000-000000000002'),
('33333333-0005-0000-0000-000000000005', '22222222-0003-0000-0000-000000000003'),
('33333333-0005-0000-0000-000000000005', '22222222-0007-0000-0000-000000000007'),
('33333333-0006-0000-0000-000000000006', '22222222-0003-0000-0000-000000000003'),
('33333333-0006-0000-0000-000000000006', '22222222-0004-0000-0000-000000000004');

-- 7. Sample Criteria with Evidence Quotes (Erasmus Mundus EMJM)
INSERT INTO scholarship_criteria (
  scholarship_id, criterion_key, label, category, weight, required_summary,
  required_doc_category, min_gpa, min_ielts, min_experience_years, allowed_degrees,
  quote_text, quote_source, quote_section,
  agent_reasoning_met, agent_reasoning_partial, agent_reasoning_missing,
  action_if_not_met, sort_order
) VALUES
(
  '22222222-0001-0000-0000-000000000001', 'em-gpa', 'Thành tích học tập (GPA)', 'gpa', 25,
  'Tối thiểu 3.20/4.0 (ưu tiên > 3.60)', NULL, 3.20, NULL, NULL, NULL,
  'Applicants must hold a Bachelor degree with a strong academic record (equivalent to a minimum GPA of 3.2/4.0 or upper second-class honours).',
  'EMJM Programme Guide 2027', 'Section 3.2 — Academic Eligibility',
  'GPA 3.78/4.00 vượt xa ngưỡng tối thiểu 3.20 và cao hơn mức trung vị hồ sơ trúng tuyển (3.65).',
  'GPA nằm ở mức an toàn nhưng thấp hơn nhẹ so với nhóm ứng viên cạnh tranh.',
  'GPA hiện tại thấp hơn ngưỡng tối thiểu quy định.',
  'Giải trình thêm về độ khó chương trình và nhấn mạnh thứ hạng trong lớp ở CV/LoR.', 1
),
(
  '22222222-0001-0000-0000-000000000001', 'em-lang', 'Năng lực ngoại ngữ (IELTS)', 'language', 20,
  'IELTS Academic ≥ 6.5 (không kỹ năng < 6.0)', NULL, NULL, 6.5, NULL, NULL,
  'Proof of English proficiency at C1 or high B2 level is mandatory: IELTS Academic overall 6.5 with no band below 6.0, taken within 24 months.',
  'Consortium Admission Handbook', 'Annex B — Language Requirements',
  'IELTS 7.5 (mọi kỹ năng ≥ 7.0) đã được xác minh qua tệp TRF 2026.',
  'Điểm ngoại ngữ đạt gần ngưỡng yêu cầu.',
  'Chứng chỉ tiếng Anh chưa đạt ngưỡng IELTS 6.5.',
  'Thi lại IELTS hoặc bổ sung TOEFL iBT tương đương trước ngày 12/01/2027.', 2
),
(
  '22222222-0001-0000-0000-000000000001', 'em-degree', 'Bậc học & Chuyên ngành mục tiêu', 'degree', 15,
  'Dự tuyển Thạc sĩ ngành STEM/Data', NULL, NULL, NULL, NULL, ARRAY['Thạc sĩ']::degree_level[],
  'Candidates must apply for full-time Master-level enrolment across at least two consortium host universities in Computer Science, Data Science, or related fields.',
  'EMJM Call for Proposals', 'Eligibility Criteria §1',
  'Bậc dự tuyển Thạc sĩ cùng chuyên ngành Khoa học Dữ liệu & AI khớp hoàn toàn.',
  'Chuyên ngành gần đúng nhưng cần nhấn mạnh môn Toán/Lập trình.',
  'Chương trình EMJM chỉ tài trợ cho bậc Thạc sĩ chính quy.',
  'Điều chỉnh bậc mục tiêu trong hồ sơ.', 3
),
(
  '22222222-0001-0000-0000-000000000001', 'em-exp', 'Kinh nghiệm nghiên cứu & thực tiễn', 'experience', 15,
  'Khuyến nghị ≥ 1.0 năm nghiên cứu/làm việc', NULL, NULL, NULL, 1.0, NULL,
  'Relevant research internships, peer-reviewed publications, or industry experience in applied data science are strongly weighted during consortium ranking.',
  'Selection Rubric 2027', 'Criterion C — Research Potential (15%)',
  '1.8 năm kinh nghiệm dữ liệu + 14 tháng nghiên cứu tại HUST AI Lab + 1 bài báo IEEE.',
  'Đã có nền tảng ban đầu nhưng chưa đủ 12 tháng tích lũy.',
  'Chưa ghi nhận kinh nghiệm nghiên cứu hoặc thực tập.',
  'Bổ sung chi tiết các dự án học thuật vào CV.', 4
),
(
  '22222222-0001-0000-0000-000000000001', 'em-doc-sop', 'Thư động lực (Motivation Letter / SOP)', 'document', 15,
  'Tệp SOP / Essay đã hoàn thiện & xác minh', 'SOP / Essay', NULL, NULL, NULL, NULL,
  'A tailored motivation statement (max. 2 pages) clearly explaining academic trajectory, mobility track preference, and societal impact is compulsory.',
  'Application Checklist', 'Required Uploads #4',
  'Tài liệu SOP đã được tải lên và xác minh hoàn chỉnh.',
  'Đã tải bản thảo SOP nhưng Agent đánh dấu "Cần kiểm tra".',
  'Chưa tìm thấy tệp SOP / Essay liên kết với học bổng này.',
  'Chỉnh sửa SOP, bổ sung lý do chọn mobility track và xác nhận lại trong Documents.', 5
),
(
  '22222222-0001-0000-0000-000000000001', 'em-doc-lor', 'Thư giới thiệu học thuật', 'document', 10,
  'Tối thiểu 1–2 thư giới thiệu có chữ ký', 'Thư giới thiệu', NULL, NULL, NULL, NULL,
  'Two signed academic reference letters on official institutional letterhead must be uploaded prior to the final submission cutoff.',
  'Application Checklist', 'Required Uploads #5',
  'Đã xác minh LoR_Prof_TranDucMinh_Signed.pdf có tiêu đề thư chính thức và chữ ký GVHD.',
  'Thư giới thiệu đang chờ rà soát OCR.',
  'Thiếu thư giới thiệu học thuật.',
  'Tải lên thêm thư giới thiệu #2 từ giảng viên bộ môn.', 6
);

-- 8. Milestones (Deadline Tracker)
INSERT INTO milestones (profile_id, scholarship_id, title, due_date, priority, completed, owner_note) VALUES
('11111111-1111-1111-1111-111111111111', '22222222-0002-0000-0000-000000000002',
 'Hoàn thiện SOP nêu rõ 2 trường đại học Đức mục tiêu', '2026-12-26', 'high', FALSE,
 'Tham khảo MSc Data Science tại LMU Munich & TU Berlin'),
('11111111-1111-1111-1111-111111111111', '22222222-0002-0000-0000-000000000002',
 'Nộp hồ sơ chính thức trên DAAD Portal', '2027-01-03', 'high', FALSE,
 'Hạn cuối 23:59 CET — kiểm tra PDF ≤ 10MB'),
('11111111-1111-1111-1111-111111111111', '22222222-0007-0000-0000-000000000007',
 'Xác nhận thư đề cử từ Paris-Saclay Graduate School', '2026-12-30', 'high', FALSE,
 'Đã gửi email nhắc bộ phận International Relations'),
('11111111-1111-1111-1111-111111111111', '22222222-0007-0000-0000-000000000007',
 'Chốt hồ sơ đề cử Campus France Eiffel', '2027-01-08', 'high', FALSE,
 'Trường đại học Pháp trực tiếp gửi lên hệ thống'),
('11111111-1111-1111-1111-111111111111', '22222222-0001-0000-0000-000000000001',
 'Xin thư giới thiệu học thuật #2 từ TS. Lê Hoàng Nam', '2027-01-02', 'high', FALSE,
 'Đã gửi CV và bản tóm tắt khóa luận'),
('11111111-1111-1111-1111-111111111111', '22222222-0001-0000-0000-000000000001',
 'Chốt & nộp hồ sơ Erasmus Mundus EMJM', '2027-01-12', 'high', FALSE,
 'Kiểm tra lại thứ tự ưu tiên 3 mobility track'),
('11111111-1111-1111-1111-111111111111', '22222222-0003-0000-0000-000000000003',
 'Rút gọn bài luận Gates Cambridge xuống 500 từ', '2027-01-15', 'medium', FALSE,
 'Tập trung 4 tiêu chí cốt lõi của Gates Cambridge'),
('11111111-1111-1111-1111-111111111111', '22222222-0001-0000-0000-000000000001',
 'Công chứng & scan bảng điểm tiếng Anh HUST', '2026-11-28', 'medium', TRUE,
 'Đã xác minh qua hệ thống OCR với độ tin cậy 98%'),
('11111111-1111-1111-1111-111111111111', '22222222-0004-0000-0000-000000000004',
 'Tách riêng Personal Statement & Study Objective', '2027-02-05', 'medium', FALSE,
 'Nhấn mạnh kế hoạch đóng góp tại Việt Nam sau tốt nghiệp'),
('11111111-1111-1111-1111-111111111111', '22222222-0006-0000-0000-000000000006',
 'Gửi email tiếp cận giáo sư hướng dẫn tại ĐH Tokyo & Kyoto', '2027-03-10', 'low', FALSE,
 'Đính kèm bài báo IEEE RIVF và tóm tắt Research Plan');
