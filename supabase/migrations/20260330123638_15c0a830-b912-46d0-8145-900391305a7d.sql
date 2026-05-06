
UPDATE public.knowledge_base 
SET content = content || E'\n\n🔴 ملاحظة: هذا الإجراء خاص بفروع الدارك ستور فقط. في الفروع الأخرى يمكن إضافة تعليق تاريخ على أي منتج بدون قيود.'
WHERE id = '312f67af-942d-421e-8457-b078b2ee05bd';
