import { useEffect, useState } from 'react'
import ChatWidget from './ChatWidget'

async function gql(query, variables) {
  const res = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  const json = await res.json()
  if (json.errors) throw new Error(json.errors[0].message)
  return json.data
}

const CAT_QUERY = `{ categoryList(filters:{ids:{eq:"2"}}){
  children{ uid name product_count children{ uid name product_count } } } }`

const PRODUCT_QUERY = `
query($filter: ProductAttributeFilterInput, $search: String, $sort: ProductAttributeSortInput) {
  products(filter: $filter, search: $search, sort: $sort, pageSize: 24) {
    total_count
    items {
      sku name
      small_image { url }
      price_range { minimum_price {
        regular_price { value }
        final_price { value currency }
        discount { percent_off }
      } }
    }
  }
}`

const SORTS = {
  '': undefined,
  'price-asc': { price: 'ASC' },
  'price-desc': { price: 'DESC' },
  'name-asc': { name: 'ASC' },
}

function flatten(list) {
  const out = []
  list.forEach(c => {
    if (c.product_count > 0) out.push({ uid: c.uid, name: c.name })
    ;(c.children || []).forEach(s => {
      if (s.product_count > 0) out.push({ uid: s.uid, name: `${c.name} · ${s.name}` })
    })
  })
  return out
}

const money = (v, cur) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD' }).format(v)

export default function App() {
  const [cats, setCats] = useState([])
  const [cat, setCat] = useState(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('')
  const [products, setProducts] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    gql(CAT_QUERY).then(d => {
      const list = flatten(d.categoryList[0].children)
      setCats(list)
      if (list.length) setCat(list[0].uid)
    }).catch(e => setError(e.message))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    if (!search && !cat) return
    setLoading(true)
    const vars = {
      sort: SORTS[sort],
      ...(search ? { search } : { filter: { category_uid: { eq: cat } } }),
    }
    gql(PRODUCT_QUERY, vars)
      .then(d => { setProducts(d.products.items); setTotal(d.products.total_count); setError('') })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [cat, search, sort])

  return (
    <>
      <header className="header">
        <div className="wrap">
          <div className="logo">YourOwn<span>Store</span></div>
          <input className="search" placeholder="Search products..."
            value={searchInput} onChange={e => setSearchInput(e.target.value)} />
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <h1>Gear up for<br />every workout.</h1>
          <p>Premium activewear and accessories. Ask our AI assistant to help you find the perfect fit.</p>
        </div>
      </section>

      <main className="wrap">
        <div className="chips">
          {cats.map(c => (
            <button key={c.uid}
              className={'chip' + (!search && cat === c.uid ? ' active' : '')}
              onClick={() => { setSearchInput(''); setSearch(''); setCat(c.uid) }}>
              {c.name}
            </button>
          ))}
        </div>

        <div className="toolbar">
          <span>{loading ? 'Loading...' : `${total} products`}</span>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="">Sort: Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="name-asc">Name: A to Z</option>
          </select>
        </div>

        <div className="grid">
          {error && <div className="error">{error}</div>}
          {loading && Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" />)}
          {!loading && !error && products.length === 0 && <div className="empty">No products found.</div>}
          {!loading && products.map(p => {
            const pr = p.price_range.minimum_price
            const off = pr.discount?.percent_off
            return (
              <article key={p.sku} className="card">
                {off > 0 && <span className="badge">-{Math.round(off)}%</span>}
                <div className="img"><img src={p.small_image.url} alt={p.name} loading="lazy" /></div>
                <div className="info">
                  <h3>{p.name}</h3>
                  <div className="price">
                    <b>{money(pr.final_price.value, pr.final_price.currency)}</b>
                    {off > 0 && <s>{money(pr.regular_price.value, pr.final_price.currency)}</s>}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </main>

      <ChatWidget />
    </>
  )
}
