import fs from 'node:fs'

function replace(file, pairs) {
  let s = fs.readFileSync(file, 'utf8')
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`not found in ${file}: ${a.slice(0, 70)}`)
    s = s.replace(a, b)
  }
  fs.writeFileSync(file, s, 'utf8')
}


replace('src/pages/BuildPage.tsx', [
  [
    `          <button
            key={item.key}
            type="button"
            onMouseEnter={() => sfx.hover()}`,
    `          <motion.button
            key={item.key}
            type="button"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onMouseEnter={() => sfx.hover()}`,
  ],
  [
    `                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
          </button>`,
    `                transition={{ type: 'spring', stiffness: 620, damping: 34 }}
              />
            )}
          </motion.button>`,
  ],
])


replace('src/pages/Settings.tsx', [
  [
    `              <button
                key={t.id}
                type="button"
                onMouseEnter={() => sfx.hover()}`,
    `              <motion.button
                key={t.id}
                type="button"
                whileHover={{ x: 3, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                onMouseEnter={() => sfx.hover()}`,
  ],
])


replace('src/components/features/VersionPicker.tsx', [
  [
    `      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={() => sfx.hover()}`,
    `      <motion.button
        ref={triggerRef}
        type="button"
        whileHover={{ y: -1, scale: 1.008 }}
        whileTap={{ scale: 0.985 }}
        onMouseEnter={() => sfx.hover()}`,
  ],
])


replace('src/components/ui/Menu.tsx', [
  [
    `              <button
                type="button"
                onMouseEnter={() => sfx.hover()}`,
    `              <motion.button
                type="button"
                whileHover={{ x: 3, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                onMouseEnter={() => sfx.hover()}`,
  ],
  [
    `                className={clsx(
                  'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',`,
    `                className={clsx(
                  'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',`,
  ],
])

console.log('tabs/motion updated')
