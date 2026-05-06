
-- Update FAQ: branches - remove سيتي ستارز and زايد أقسام questions
UPDATE faq_categories SET questions = '["إيه مواعيد عمل الفروع؟", "أنهي فروع فيها قسم السوشي؟", "أنهي فروع فيها ماكينة الدفع الذاتي؟", "أنهي فروع فيها تسوية سمك؟", "أنهي فروع فيها قسم تورتينا؟"]'::jsonb, updated_at = now() WHERE id = '07c7a248-edf0-418b-b4ab-f17fc3bf51e8';

-- Update FAQ: complaints - rename شكاوى بعد 11
UPDATE faq_categories SET questions = '["إيه أنواع الشكاوى؟", "إمتى أعمل شكوى تأخير توصيل؟", "إيه شكاوى جودة المنتج؟", "إيه شكاوى Wrong Transaction؟", "ايه إجراءات الشكاوي بعد 11 بليل؟"]'::jsonb, updated_at = now() WHERE id = '5eb80ad1-dc0b-41f6-97c8-4184572dfede';

-- Update FAQ: follow_up - remove الحالة الأولى and الثانية, add تيكت and ملاحظات
UPDATE faq_categories SET questions = '["إيه إجراءات متابعة طلب متأخر؟", "إيه موضوع استبدال المنتجات بدون الرجوع للعميل ADB؟", "إمتى أعمل شكوى تأخير توصيل؟", "ايه التيكت اللي هعملها في حالة متابعة الطلب؟", "إيه ملاحظات الطلب بعد التحضير؟"]'::jsonb, updated_at = now() WHERE id = '36a88249-9b6a-456a-ba46-376cffaabcfe';

-- Deactivate FAQ: one_hour_delivery
UPDATE faq_categories SET is_active = false, updated_at = now() WHERE id = '05b3c933-e171-41ca-bfdf-29d5df4aa44e';

-- Update FAQ: fish - add new questions, rename نقاط
UPDATE faq_categories SET questions = '["إيه أنواع الأسماك المتاحة في سعودي؟", "إيه أسماك البحر الأحمر المتوفرة؟", "إيه أسماك البحر الأبيض المتوفرة؟", "إيه طرق تسوية السمك البلطي والبوري؟", "ماهي طرق تسوية الجمبري؟", "ماهي طرق تنظيف الجمبري؟", "ما هي طرق تسوية السمك بشكل عام؟", "إيه سياسات طلب السمك؟", "إيه مواعيد توصيل الأسماك؟", "ماهي البيانات اللي لازم نسألها في طلب السمك؟"]'::jsonb, updated_at = now() WHERE id = 'f46f929e-0fd1-4f68-b002-5bc642b4690a';

-- Update FAQ: ready_meals - rename ticket question
UPDATE faq_categories SET questions = '["إيه الفروع اللي فيها قسم المأكولات الجاهزة؟", "إيه مواعيد عمل قسم المأكولات الجاهزة؟", "كام مدة تجهيز طلبات المأكولات الجاهزة؟", "هل فيه توصيل للمأكولات الجاهزة؟", "كيفية عمل طلب خاص بـ Hot Food؟"]'::jsonb, updated_at = now() WHERE id = 'd8e2ce97-423e-4d65-b232-a25daa698ee5';

-- Update FAQ: digital_substitution - remove ملاحظات الطلب بعد التحضير
UPDATE faq_categories SET questions = '["إيه خدمة الاستبدال الرقمي Digital Substitution؟", "إزاي أعمل شكوى تغيير مدة الاستبدال الرقمي؟", "إيه البدائل الرقمية المتاحة؟"]'::jsonb, updated_at = now() WHERE id = '77e9b296-8c97-4ea9-9e78-4a8e5c464369';
