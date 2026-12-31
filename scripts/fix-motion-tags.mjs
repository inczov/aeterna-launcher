import fs from 'node:fs'

function fix(file, pairs) {
  let s = fs.readFileSync(file, 'utf8')
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`not found: ${file} ${a.slice(0, 80)}`)
    s = s.replaceAll(a, b)
  }
  fs.writeFileSync(file, s, 'utf8')
}

fix('src/components/features/VersionPicker.tsx', [
  [`      </button>

      {typeof document`, `      </motion.button>

      {typeof document`],
])

fix('src/components/ui/Menu.tsx', [
  [`              </button>
            </div>`, `              </motion.button>
            </div>`],
])

fix('src/pages/Settings.tsx', [
  [`              </button>
            )`, `              </motion.button>
            )`],
])

console.log('tags fixed')
