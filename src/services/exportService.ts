import {
  escapeCsvCell,
  type BidRecord,
  type Player,
  type Team,
  type Tournament,
} from '../types/auction';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'auction';
}

export function exportPlayersCsv(tournament: Tournament, players: Player[], teams: Team[]) {
  const teamMap = new Map(teams.map((t) => [t.id, t.name]));
  const headers = [
    'Player ID',
    'Lot Order',
    'Full Name',
    'Nickname',
    'Role',
    'Category',
    'City',
    'Age',
    'Batting Style',
    'Bowling Style',
    'Previous Team',
    'Base Price',
    'Registration Status',
    'Auction Status',
    'Sold Price',
    'Sold To Team',
    'Matches',
    'Runs',
    'Wickets',
    'Strike Rate',
    'Economy',
  ];

  const rows = players.map((p) =>
    [
      p.playerCode,
      p.lotOrder,
      p.fullName,
      p.nickname,
      p.role,
      p.categoryName,
      p.city,
      p.age ?? '',
      p.battingStyle,
      p.bowlingStyle,
      p.previousTeam,
      p.basePrice,
      p.registrationStatus,
      p.auctionStatus,
      p.soldPrice ?? '',
      p.soldToTeamId ? teamMap.get(p.soldToTeamId) ?? '' : '',
      p.stats.matches,
      p.stats.runs,
      p.stats.wickets,
      p.stats.strikeRate,
      p.stats.economy,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${slugify(tournament.name)}-players.csv`
  );
}

export function exportBidsCsv(tournament: Tournament, bids: BidRecord[]) {
  const headers = ['Timestamp', 'Player', 'Team', 'Code', 'Previous Bid', 'Bid Amount', 'Source'];
  const rows = bids.map((b) =>
    [
      new Date(b.placedAt).toISOString(),
      b.playerName,
      b.teamName,
      b.teamShortCode,
      b.previousAmount,
      b.amount,
      b.source,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${slugify(tournament.name)}-bid-history.csv`
  );
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) workbook with two tabs:
 * Teams Summary and Sold Players Ledger. Safe XML escaping prevents injection.
 */
function escapeXml(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return safe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportExcelWorkbook(tournament: Tournament, players: Player[], teams: Team[]) {
  const teamMap = new Map(teams.map((t) => [t.id, t.name]));

  const teamRows = teams
    .map(
      (t) =>
        `<Row>
          <Cell><Data ss:Type="String">${escapeXml(t.name)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(t.shortCode)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(t.ownerName)}</Data></Cell>
          <Cell><Data ss:Type="Number">${t.initialPurse}</Data></Cell>
          <Cell><Data ss:Type="Number">${t.totalSpent}</Data></Cell>
          <Cell><Data ss:Type="Number">${t.remainingPurse}</Data></Cell>
          <Cell><Data ss:Type="Number">${t.totalPlayers}</Data></Cell>
          <Cell><Data ss:Type="Number">${t.maxSquadSize}</Data></Cell>
        </Row>`
    )
    .join('');

  const playerRows = players
    .map(
      (p) =>
        `<Row>
          <Cell><Data ss:Type="String">${escapeXml(p.playerCode)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(p.fullName)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(p.role)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(p.categoryName)}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(p.auctionStatus)}</Data></Cell>
          <Cell><Data ss:Type="Number">${p.basePrice}</Data></Cell>
          <Cell><Data ss:Type="Number">${p.soldPrice ?? 0}</Data></Cell>
          <Cell><Data ss:Type="String">${escapeXml(p.soldToTeamId ? teamMap.get(p.soldToTeamId) ?? '' : '')}</Data></Cell>
        </Row>`
    )
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Teams Summary">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">Team</Data></Cell>
    <Cell><Data ss:Type="String">Code</Data></Cell>
    <Cell><Data ss:Type="String">Owner</Data></Cell>
    <Cell><Data ss:Type="String">Initial Purse</Data></Cell>
    <Cell><Data ss:Type="String">Total Spent</Data></Cell>
    <Cell><Data ss:Type="String">Remaining Purse</Data></Cell>
    <Cell><Data ss:Type="String">Players</Data></Cell>
    <Cell><Data ss:Type="String">Max Squad</Data></Cell>
   </Row>
   ${teamRows}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="Players Ledger">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">Player ID</Data></Cell>
    <Cell><Data ss:Type="String">Full Name</Data></Cell>
    <Cell><Data ss:Type="String">Role</Data></Cell>
    <Cell><Data ss:Type="String">Category</Data></Cell>
    <Cell><Data ss:Type="String">Status</Data></Cell>
    <Cell><Data ss:Type="String">Base Price</Data></Cell>
    <Cell><Data ss:Type="String">Sold Price</Data></Cell>
    <Cell><Data ss:Type="String">Franchise</Data></Cell>
   </Row>
   ${playerRows}
  </Table>
 </Worksheet>
</Workbook>`;

  triggerDownload(
    new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' }),
    `${slugify(tournament.name)}-report.xls`
  );
}

export function exportJsonBackup(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json' }), filename);
}

export function triggerPrintPdfReport() {
  window.print();
}
