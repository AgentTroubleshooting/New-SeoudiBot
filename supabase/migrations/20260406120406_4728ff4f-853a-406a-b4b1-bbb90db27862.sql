UPDATE knowledge_base SET 
  keywords = array_append(keywords, 'كلاتة'),
  aliases = array_append(array_append(aliases, 'كلاتة'), 'الكلاتة')
WHERE id = '45658af4-e195-4c59-8ac0-1998200aca83';