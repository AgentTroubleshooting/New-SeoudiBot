UPDATE branch_regions 
SET delivery_times = '["من 11ص الي 1 م", "من 3 م الي 5 م", "من 9 م الي 11 م"]'::jsonb
WHERE branch = 'دريم' AND region = 'الواحات';