import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Badge, Empty, Img, useLoad } from '../../components/common.jsx';
import { restaurantPhoto } from '../../food-photos.js';
import { dateTime, won } from '../../format.js';

export default function Orders() {
  const { data, error, loading } = useLoad(() => api('/orders'), []);
  return (
    <>
      <h1>주문 내역</h1>
      <Alert error={error} />
      {loading && !data && <p className="muted">불러오는 중…</p>}
      {data?.length === 0 && <Empty>아직 주문이 없습니다. <Link to="/">음식점 둘러보기</Link></Empty>}
      <div className="stack">
        {data?.map((o) => (
          <Link key={o.order_id} to={`/orders/${o.order_id}`} className="card order-row">
            <Img src={restaurantPhoto({ restaurant_id: o.restaurant_id, image_path: o.restaurant_image_path })} alt="" className="order-thumb" />
            <div className="grow">
              <div className="row gap">
                <strong>{o.restaurant_name}</strong>
                <Badge>{o.order_status}</Badge>
                {o.payment_status === '결제취소' && <Badge>결제취소</Badge>}
                {o.is_guaranteed && <Badge tone="teal">최저가 보장 −{won(o.guarantee_amount)}</Badge>}
              </div>
              <div className="muted small">#{o.order_id} · {dateTime(o.ordered_at)} · {o.items_summary}</div>
            </div>
            <strong className="order-amount">{won(o.final_amount)}</strong>
          </Link>
        ))}
      </div>
    </>
  );
}
