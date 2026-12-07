import { Link } from "react-router";

export default function ProductTable({ products, labelledBy, onEdit, saving }) {
  return (
    <div className="admin-table-scroll" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <table aria-labelledby={labelledBy}>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Package</th>
            <th scope="col">Category</th>
            {onEdit && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.product_id}>
              <th scope="row">
                <Link to={`/products/${product.product_id}`}>{product.name}</Link>
                {(product.brand || product.variant) && (
                  <small>{[product.brand, product.variant].filter(Boolean).join(" · ")}</small>
                )}
              </th>
              <td>{product.package_size} {product.unit}</td>
              <td>{product.category}</td>
              {onEdit && (
                <td>
                  <button
                    type="button"
                    className="account-button"
                    aria-label={`Edit ${product.name}`}
                    disabled={saving}
                    onClick={() => onEdit(product)}
                  >
                    Edit
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
