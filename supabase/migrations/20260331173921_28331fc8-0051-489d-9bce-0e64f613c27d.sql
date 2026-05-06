UPDATE branch_regions
SET delivery_times = '["خدمة التوصيل متاحة طوال ايام الاسبوع في المواعيد التالية:\nمن 8 صباحاً حتى 10 صباحاً\nمن 11 صباحاً حتى 1 مساءاً\nمن 2 مساءاً حتى 4 مساءاً\nمن 4 مساءاً إلى 6 مساءاً\nمن 8 مساءاً إلى 10 مساءاً"]'::jsonb
WHERE region = 'حدائق اكتوبر' AND branch = 'دريم' AND (delivery_times = '[]'::jsonb OR delivery_times IS NULL);