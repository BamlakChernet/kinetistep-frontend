import { useMemo, useState } from 'react';
import {
  Download,
  Footprints,
  CalendarDays,
  BarChart3,
  Zap,
  Clock,
  Sun,
  FileSpreadsheet,
  ShoppingBag,
  Info,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import Header from '../../components/layout/Header';
import StatCard from '../../components/common/StatCard';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import Button from '../../components/common/Button';
import { useToast } from '../../components/common/Toast';
import HeadlineBanner from '../../components/dashboard/HeadlineBanner';
import HourlyProfileChart from '../../components/analytics/HourlyProfileChart';
import DailyTrendChart from '../../components/analytics/DailyTrendChart';
import PeriodSplit from '../../components/analytics/PeriodSplit';
import PaymentModal from '../../components/payments/PaymentModal';
import useApi from '../../hooks/useApi';
import { getFootfallReport, getTiles, DEFAULT_DEVICE_ID } from '../../services/dashboardService';
import { getProducts, getOrders, downloadOrderReport } from '../../services/paymentService';
import { saveResponseAsDownload } from '../../utils/download';
import { ICON } from '../../utils/statColors';
import { formatInt, formatEnergyMwh, formatEtb } from '../../utils/formatters';
import './BusinessReports.css';

const PRODUCT_DAYS = {
  'individual-report': 7,
  'historical-report': 30,
};

const daysForProduct = (product) => product?.days ?? PRODUCT_DAYS[product?.id] ?? null;

const BusinessReports = () => {
  const [selectedDays, setSelectedDays] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const { addToast } = useToast();

  const shop = useApi(getProducts, []);
  const orders = useApi(getOrders, []);
  const tiles = useApi(getTiles, []);

  const products = useMemo(() => shop.data?.products ?? [], [shop.data]);

  const unlockedByProduct = useMemo(() => {
    const map = {};
    const combined = [...recentOrders, ...(orders.data?.orders ?? [])];
    for (const o of combined) {
      if (o?.status !== 'paid' || o.device_id !== DEFAULT_DEVICE_ID) continue;
      if (!map[o.product_id]) map[o.product_id] = o;
    }
    return map;
  }, [recentOrders, orders.data]);

  const unlockedByDays = useMemo(() => {
    const map = {};
    for (const [productId, order] of Object.entries(unlockedByProduct)) {
      const product = products.find((p) => p.id === productId);
      const days = daysForProduct(product) ?? PRODUCT_DAYS[productId];
      if (days && !map[days]) map[days] = order;
    }
    return map;
  }, [unlockedByProduct, products]);

  const unlockedDayOptions = useMemo(
    () => Object.keys(unlockedByDays).map(Number).sort((a, b) => a - b),
    [unlockedByDays]
  );

  const activeDays = useMemo(() => {
    if (selectedDays && unlockedByDays[selectedDays]) return selectedDays;
    if (unlockedDayOptions.includes(30)) return 30;
    if (unlockedDayOptions.includes(7)) return 7;
    return unlockedDayOptions[0] ?? null;
  }, [selectedDays, unlockedByDays, unlockedDayOptions]);

  const activeOrder = activeDays ? unlockedByDays[activeDays] : null;
  const hasTileReadings = useMemo(
    () => (tiles.data?.tiles ?? []).some((t) => t.device_id === DEFAULT_DEVICE_ID),
    [tiles.data]
  );
  const tilesEmptyKnown = !tiles.loading && !tiles.error && !hasTileReadings;

  const report = useApi(
    () =>
      activeOrder && hasTileReadings
        ? getFootfallReport(DEFAULT_DEVICE_ID, activeDays)
        : Promise.resolve(null),
    [activeOrder?.order_id, activeDays, hasTileReadings]
  );

  const handleRefresh = () => {
    shop.refetch();
    orders.refetch();
    tiles.refetch();
    if (activeOrder && hasTileReadings) report.refetch();
  };

  const handleOrderPlaced = (order) => {
    setRecentOrders((prev) => [order, ...prev]);
    const days = PRODUCT_DAYS[order.product_id] ?? daysForProduct(products.find((p) => p.id === order.product_id));
    if (days) setSelectedDays(days);
    setDownloadError('');
    orders.refetch();
    addToast({
      message: `Simulated order recorded: ${order.product_name} (${formatEtb(order.amount_etb)})`,
      type: 'success',
    });
  };

  const handleDownloadCsv = async () => {
    if (!activeOrder) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const res = await downloadOrderReport(activeOrder.order_id);
      const filename = await saveResponseAsDownload(
        res,
        `${activeOrder.product_id}-${activeOrder.order_id}.csv`
      );
      addToast({ message: `Report downloaded: ${filename}`, type: 'success' });
    } catch (err) {
      const msg =
        err?.status === 403
          ? 'You do not have access to this purchased report.'
          : err?.message || 'Could not download the CSV report.';
      setDownloadError(msg);
      addToast({ message: msg, type: 'error' });
    } finally {
      setDownloading(false);
    }
  };

  const initialLoading =
    (shop.loading && !shop.data) ||
    (orders.loading && !orders.data && !orders.error) ||
    (tiles.loading && !tiles.data && !tiles.error);

  if (initialLoading) return <LoadingSpinner fullPage text="Loading reports…" />;

  const isSessionError = orders.error?.status === 401 || orders.error?.kind === 'unauthorized';
  const R = report.data;
  const profileTotal = R ? (R.hourly_profile || []).reduce((s, p) => s + (p.steps || 0), 0) : 0;

  return (
    <div className="business-reports">
      <Header
        title="Reports"
        subtitle={`Tile ${DEFAULT_DEVICE_ID} · report packages & detailed analytics`}
        onRefresh={handleRefresh}
        actions={
          unlockedDayOptions.length > 1 ? (
            <select
              className="biz-range-select"
              value={activeDays ?? ''}
              onChange={(e) => {
                setSelectedDays(Number(e.target.value));
                setDownloadError('');
              }}
              aria-label="Select unlocked report range"
            >
              {unlockedDayOptions.map((d) => (
                <option key={d} value={d}>Last {d} days</option>
              ))}
            </select>
          ) : undefined
        }
      />

      <div className="page-content page-enter">
        <div className="dash-card shop-card">
          <div className="dash-card-header">
            <h3 className="dash-card-title">Report packages</h3>
            <span className="chart-unit-tag">Simulated purchase · ETB</span>
          </div>

          <div className="scope-note">
            <Info size={14} />
            <p>
              Select a 7-day or 30-day package to unlock its detailed analytics and CSV download.
              Checkout is <strong>simulated</strong> — no real money moves and no card details are
              collected. Unlocking is a frontend demonstration using your existing order history,
              not secure purchase enforcement.
            </p>
          </div>

          {tilesEmptyKnown && (
            <div className="report-no-data-notice">
              <Info size={14} />
              <p>
                No tile readings have been uploaded for <strong>{DEFAULT_DEVICE_ID}</strong> yet.
                Report data and simulated checkout will become available once the tile starts
                uploading readings.
              </p>
            </div>
          )}

          {tiles.error && (
            <ErrorState error={tiles.error} onRetry={tiles.refetch} compact />
          )}

          {isSessionError ? (
            <EmptyState
              title="Session expired"
              hint="Your session has expired. Redirecting you to sign in…"
            />
          ) : orders.error ? (
            <ErrorState error={orders.error} onRetry={orders.refetch} compact />
          ) : null}

          {shop.error ? (
            <ErrorState error={shop.error} onRetry={shop.refetch} compact />
          ) : !products.length ? (
            <EmptyState title="No report packages available" hint="The shop catalog is currently empty." />
          ) : (
            <div className="shop-products-grid">
              {products.map((p) => {
                const days = daysForProduct(p);
                const ownedOrder = unlockedByProduct[p.id];
                const isSelected = Boolean(ownedOrder && activeDays === days);
                return (
                  <div
                    key={p.id}
                    className={`shop-product-card ${isSelected ? 'shop-product-card-active' : ''}`}
                  >
                    <div className="shop-product-head">
                      <span className="shop-product-icon">
                        {ownedOrder ? <CheckCircle2 size={18} /> : <ShoppingBag size={18} />}
                      </span>
                      {ownedOrder ? (
                        <span className="shop-unlocked-badge">Unlocked (simulated)</span>
                      ) : (
                        <span className="shop-product-price">{formatEtb(p.price_etb)}</span>
                      )}
                    </div>
                    <p className="shop-product-name">{p.name}</p>
                    <p className="shop-product-desc">{p.description}</p>
                    <span className="shop-product-format">
                      {days ? `${days}-day analytics + CSV` : 'Delivered as CSV'}
                    </span>

                    {ownedOrder ? (
                      <Button
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        fullWidth
                        onClick={() => {
                          if (days) setSelectedDays(days);
                          setDownloadError('');
                        }}
                      >
                        {isSelected
                          ? `Viewing ${days}-day report`
                          : `View ${days}-day report`}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        fullWidth
                        disabled={tilesEmptyKnown || Boolean(orders.error)}
                        onClick={() => setSelectedProduct(p)}
                      >
                        {tilesEmptyKnown ? 'Waiting for tile data' : 'Select & checkout'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {recentOrders[0] && (
            <div className="shop-last-order">
              <p>
                Latest simulated order: <strong>{recentOrders[0].product_name}</strong> ·{' '}
                {formatEtb(recentOrders[0].amount_etb)} · status{' '}
                <strong>{recentOrders[0].status}</strong> (simulated) · order{' '}
                <code>{recentOrders[0].order_id}</code>
              </p>
            </div>
          )}
        </div>

        {!activeOrder ? (
          <div className="dash-card report-locked-card">
            <div className="report-locked-inner">
              <span className="report-locked-icon">
                <Lock size={22} />
              </span>
              <div>
                <h3 className="report-locked-title">Detailed report locked</h3>
                <p className="report-locked-hint">
                  {tilesEmptyKnown
                    ? 'The tile has not uploaded any readings yet, and no report package is unlocked for this account. Packages are listed above and will be ready for simulated checkout once readings arrive.'
                    : 'Choose the 7-day or 30-day package above and complete the simulated checkout to unlock its detailed analytics and CSV download.'}
                </p>
              </div>
            </div>
          </div>
        ) : tilesEmptyKnown ? (
          <EmptyState
            title={`No readings available for your ${activeDays}-day report`}
            hint={`Your simulated order (${activeOrder.order_id}) is saved, but no readings exist for ${DEFAULT_DEVICE_ID} yet. Detailed analytics and CSV download will appear once the tile starts uploading readings.`}
          />
        ) : report.loading ? (
          <LoadingSpinner text={`Loading ${activeDays}-day report…`} />
        ) : report.empty ? (
          <EmptyState
            title={`No readings available for your ${activeDays}-day report`}
            hint={`The backend has no readings for ${DEFAULT_DEVICE_ID} yet. Report analytics and CSV export will appear once the tile uploads readings.`}
          />
        ) : report.error ? (
          <ErrorState error={report.error} onRetry={report.refetch} />
        ) : R ? (
          <>
            <div className="dash-card report-download-card">
              <div className="report-download-head">
                <div className="report-file-icon">
                  <FileSpreadsheet size={26} />
                </div>
                <div className="report-download-info">
                  <h3 className="report-title">
                    {activeDays}-day report unlocked (simulated order <code>{activeOrder.order_id}</code>)
                  </h3>
                  <p className="report-desc">
                    Detailed hourly footfall and harvested-energy analytics for tile{' '}
                    {DEFAULT_DEVICE_ID} covering the last {activeDays} days.
                  </p>
                  <p className="report-meta">
                    <span>{R.timezone}</span>
                    <span>{formatInt(R.total_steps)} steps in period</span>
                    <span>{R.days_with_data} of {R.days} day(s) with data</span>
                  </p>
                </div>
                <div className="report-download-actions">
                  <Button
                    variant="primary"
                    size="md"
                    icon={Download}
                    loading={downloading}
                    onClick={handleDownloadCsv}
                  >
                    Download {activeDays}-day CSV
                  </Button>
                  {downloadError && <p className="report-download-error">{downloadError}</p>}
                </div>
              </div>
            </div>

            <HeadlineBanner headline={R.summary} />

            <div className="biz-stats-grid">
              <StatCard
                title="Total footfalls"
                value={formatInt(R.total_steps)}
                subtitle={`Across the selected ${R.days}-day period`}
                icon={Footprints}
                iconColor={ICON.primary()}
              />
              <StatCard
                title="Average daily footfalls"
                value={formatInt(R.daily_average_steps)}
                subtitle="Steps per day with recorded data"
                icon={CalendarDays}
                iconColor={ICON.info()}
              />
              <StatCard
                title="Days with recorded data"
                value={formatInt(R.days_with_data)}
                subtitle={`of ${R.days} requested`}
                icon={BarChart3}
                iconColor={ICON.accent()}
              />
              <StatCard
                title="Total harvested energy"
                value={formatEnergyMwh(R.total_energy_mwh)}
                subtitle="Across the selected period"
                icon={Zap}
                iconColor={ICON.success()}
              />
            </div>

            <div className="dash-row-two">
              <div className="dash-card">
                <h3 className="dash-card-title">Peak activity hour</h3>
                <div className="peak-block">
                  <Clock size={30} className="peak-icon" />
                  <div>
                    <p className="peak-value">{R.peak_hour?.label ?? '–'}</p>
                    <p className="peak-sub">{formatInt(R.peak_hour?.steps)} steps recorded</p>
                  </div>
                </div>
              </div>
              <div className="dash-card">
                <h3 className="dash-card-title">Busiest day</h3>
                <div className="peak-block">
                  <Sun size={30} className="peak-icon" />
                  <div>
                    <p className="peak-value">{R.busiest_day?.date ?? '–'}</p>
                    <p className="peak-sub">{formatInt(R.busiest_day?.steps)} steps recorded</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">Hourly footfall distribution</h3>
                <span className="chart-unit-tag">24-hour profile</span>
              </div>
              <HourlyProfileChart profile={R.hourly_profile} />
              <p className="dash-chart-note">
                Steps aggregated per local hour ({R.timezone}). Hover any hour for its range and total.
              </p>
            </div>

            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">Daily footfall trend</h3>
                <span className="chart-unit-tag">{R.days}-day period</span>
              </div>
              {R.daily?.length ? (
                <DailyTrendChart daily={R.daily} />
              ) : (
                <EmptyState title="No daily totals yet" hint="Bars appear once readings span more than one day." />
              )}
            </div>

            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">Day-part distribution</h3>
              </div>
              <PeriodSplit periods={R.periods} />
            </div>

            <div className="dash-card">
              <div className="dash-card-header">
                <h3 className="dash-card-title">Hourly breakdown</h3>
                <span className="chart-unit-tag">24 rows</span>
              </div>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hour</th>
                      <th>Steps</th>
                      <th>Share of profile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(R.hourly_profile || []).map((p) => {
                      const share = profileTotal
                        ? Number(((p.steps / profileTotal) * 100).toFixed(1))
                        : 0;
                      return (
                        <tr key={p.hour} className={p.hour === R.peak_hour?.hour ? 'hour-row-peak' : ''}>
                          <td>{p.label}</td>
                          <td className="hour-steps">{formatInt(p.steps)}</td>
                          <td>{share}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}

        <p className="biz-foot-note">
          All report metrics are calculated by the backend for tile {DEFAULT_DEVICE_ID}. Purchases
          use the simulated backend shop (no real payments). View completed orders in Payments.
        </p>
      </div>

      <PaymentModal
        isOpen={!!selectedProduct}
        product={selectedProduct}
        deviceId={DEFAULT_DEVICE_ID}
        onClose={() => setSelectedProduct(null)}
        onCheckedOut={handleOrderPlaced}
      />
    </div>
  );
};

export default BusinessReports;
