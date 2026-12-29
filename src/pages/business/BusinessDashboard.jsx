import { Link } from 'react-router-dom';
import {
  Footprints,
  Zap,
  CalendarDays,
  Radio,
  FileText,
  ArrowRight,
  Clock,
} from 'lucide-react';
import Header from '../../components/layout/Header';
import StatCard from '../../components/common/StatCard';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import StatusPill from '../../components/dashboard/StatusPill';
import useApi from '../../hooks/useApi';
import { getFootfallReport, getTiles, DEFAULT_DEVICE_ID } from '../../services/dashboardService';
import { ICON } from '../../utils/statColors';
import {
  formatInt,
  formatEnergyMwh,
  formatIsoUtcTime,
} from '../../utils/formatters';
import './BusinessDashboard.css';

const OVERVIEW_DAYS = 7;

const tileStatusLabel = (status) => {
  if (status === 'online') return 'Live';
  if (status === 'stale') return 'Stale';
  if (status === 'offline') return 'Offline';
  return 'Unknown';
};

const tileStatusSubtitle = (tile) => {
  if (!tile) return 'No readings received';
  const secs = Math.max(0, Math.round(Number(tile.age_s || 0)));
  if (tile.status === 'online') {
    return tile.last_seen_at ? `Last seen ${formatIsoUtcTime(tile.last_seen_at)}` : 'Reporting normally';
  }
  if (tile.status === 'stale') return `Last seen ${formatInt(secs)} s ago`;
  if (tile.status === 'offline') return `Last seen ${Math.round(secs / 60)} min ago`;
  return tile.last_seen_at ? `Last seen ${formatIsoUtcTime(tile.last_seen_at)}` : 'Status unavailable';
};

const tileStatusIconColor = (status) => {
  if (status === 'online') return ICON.success();
  if (status === 'stale') return ICON.warning();
  if (status === 'offline') return ICON.danger();
  return ICON.info();
};

const BusinessDashboard = () => {
  const tiles = useApi(getTiles, []);
  const tile = (tiles.data?.tiles ?? []).find((t) => t.device_id === DEFAULT_DEVICE_ID) ?? null;

  const report = useApi(
    () => (tile ? getFootfallReport(DEFAULT_DEVICE_ID, OVERVIEW_DAYS) : Promise.resolve(null)),
    [tile?.device_id]
  );

  const handleRefresh = () => {
    tiles.refetch();
    if (tile) report.refetch();
  };

  const initialLoading = tiles.loading || (Boolean(tile) && (report.loading || (!report.data && !report.error)));
  if (initialLoading) return <LoadingSpinner fullPage text="Loading dashboard overview…" />;

  if (tiles.error && !tiles.empty) {
    return (
      <div className="business-dashboard">
        <Header
          title="Business Dashboard"
          subtitle={`Tile ${DEFAULT_DEVICE_ID} · overview`}
          onRefresh={handleRefresh}
        />
        <div className="page-content page-enter">
          <ErrorState error={tiles.error} onRetry={tiles.refetch} />
        </div>
      </div>
    );
  }

  if (!tile || report.empty) {
    return (
      <div className="business-dashboard">
        <Header
          title="Business Dashboard"
          subtitle={`Tile ${DEFAULT_DEVICE_ID} · overview`}
          onRefresh={handleRefresh}
        />
        <div className="page-content page-enter">
          <EmptyState
            title="Waiting for data from the tile"
            hint="The backend has no readings for this tile yet. Your overview will appear automatically once the tile uploads readings."
          />

          <div className="dash-card biz-reports-cta">
            <div className="biz-reports-cta-body">
              <span className="biz-reports-cta-icon">
                <FileText size={20} />
              </span>
              <div>
                <h3 className="biz-reports-cta-title">Detailed historical reports</h3>
                <p className="biz-reports-cta-text">
                  Visit the Reports page to browse available 7-day and 30-day packages for peak
                  hours, day-part splits, trends, hourly tables, and CSV downloads.
                </p>
              </div>
            </div>
            <Link to="/business/reports" className="biz-reports-cta-link">
              Open Reports <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (report.error) {
    return (
      <div className="business-dashboard">
        <Header
          title="Business Dashboard"
          subtitle={`Tile ${DEFAULT_DEVICE_ID} · overview`}
          actions={<StatusPill status={tile.status} ageS={tile.age_s} />}
          onRefresh={handleRefresh}
        />
        <div className="page-content page-enter">
          <ErrorState error={report.error} onRetry={report.refetch} />
        </div>
      </div>
    );
  }

  const R = report.data;

  return (
    <div className="business-dashboard">
      <Header
        title="Business Dashboard"
        subtitle={`Tile ${DEFAULT_DEVICE_ID} · last ${OVERVIEW_DAYS} days overview`}
        actions={<StatusPill status={tile.status} ageS={tile.age_s} />}
        onRefresh={handleRefresh}
      />

      <div className="page-content page-enter">
        <div className="biz-stats-grid biz-overview-grid">
          <StatCard
            title="Total footfalls"
            value={formatInt(R.total_steps)}
            subtitle={`Last ${OVERVIEW_DAYS} days · ${R.days_with_data} of ${R.days} day(s) with data`}
            icon={Footprints}
            iconColor={ICON.primary()}
          />
          <StatCard
            title="Energy harvested"
            value={formatEnergyMwh(R.total_energy_mwh)}
            subtitle={`Last ${OVERVIEW_DAYS} days · ${R.timezone}`}
            icon={Zap}
            iconColor={ICON.accent()}
          />
          <StatCard
            title="Average daily footfalls"
            value={formatInt(R.daily_average_steps)}
            subtitle={`Last ${OVERVIEW_DAYS} days · per day with data`}
            icon={CalendarDays}
            iconColor={ICON.info()}
          />
          <StatCard
            title="Tile status"
            value={tileStatusLabel(tile.status)}
            subtitle={tileStatusSubtitle(tile)}
            icon={Radio}
            iconColor={tileStatusIconColor(tile.status)}
          />
        </div>

        <div className="dash-card biz-reports-cta">
          <div className="biz-reports-cta-body">
            <span className="biz-reports-cta-icon">
              <FileText size={20} />
            </span>
            <div>
              <h3 className="biz-reports-cta-title">Need detailed historical analysis?</h3>
              <p className="biz-reports-cta-text">
                Go to the Reports page for busiest hour and day analysis, hourly activity charts,
                day-part breakdowns, daily footfall trends, hourly tables, and CSV exports.
              </p>
            </div>
          </div>
          <Link to="/business/reports" className="biz-reports-cta-link">
            Open Reports <ArrowRight size={15} />
          </Link>
        </div>

        <p className="biz-foot-note">
          <Clock size={12} /> Overview figures cover the last {OVERVIEW_DAYS} days calculated by the
          backend for tile {DEFAULT_DEVICE_ID}.
        </p>
      </div>
    </div>
  );
};

export default BusinessDashboard;
