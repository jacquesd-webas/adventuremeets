import {
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { DataGrid, GridCellParams, GridColDef } from "@mui/x-data-grid";
import { useParams } from "react-router-dom";
import { useFetchOrganizationTemplates } from "../hooks/useFetchOrganizationTemplates";
import { useFetchOrganization } from "../hooks/useFetchOrganization";
import { shortTimestamp } from "../helpers/formatFriendlyTimestamp";
import { useState } from "react";
import { CreateOrEditTemplateModal } from "../components/templates/CreateOrEditTemplateModal";
import { AdminActionsMenu } from "../components/actions/AdminActionsMenu";
import { useDeleteTemplate } from "../hooks/useDeleteTemplate";
import ConfirmActionDialog from "../components/ConfirmActionDialog";
import { useAuth } from "../context/authContext";

function TemplatesPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const organizationRole = id ? user?.organizations?.[id] : undefined;
  const {
    data: templates,
    isLoading,
    error,
  } = useFetchOrganizationTemplates(id);
  const { data: organization } = useFetchOrganization(id);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteTargetName, setDeleteTargetName] = useState<string>("");
  const { deleteTemplateAsync } = useDeleteTemplate();

  const handleEditTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setCreateOpen(true);
  };

  const columns: GridColDef[] = [
    { field: "name", headerName: "Name", flex: 1, minWidth: 180 },
    {
      field: "ownerId",
      headerName: "Owner",
      width: 160,
      valueFormatter: (params) => {
        if (!params.value) return "Organisation";
        if (params.value === user?.id) return "You";
        return "Another organiser";
      },
    },
    { field: "description", headerName: "Description", flex: 2, minWidth: 240 },
    {
      field: "createdAt",
      headerName: "Created",
      flex: 1,
      minWidth: 160,
      valueFormatter: (params) =>
        params.value ? shortTimestamp(params.value as string) : "—",
    },
    {
      field: "updatedAt",
      headerName: "Updated",
      flex: 1,
      minWidth: 160,
      valueFormatter: (params) =>
        params.value ? shortTimestamp(params.value as string) : "—",
    },
    {
      field: "actions",
      headerName: "Actions",
      sortable: false,
      filterable: false,
      width: 64,
      align: "right",
      headerAlign: "right",
      renderCell: (params) => {
        const canManage =
          organizationRole === "admin" ||
          (organizationRole === "organizer" && params.row.ownerId === user?.id);
        if (!canManage) return null;
        return (
          <AdminActionsMenu
            onEdit={() => handleEditTemplate(params.row.id as string)}
            onDelete={() => {
              if (!id) return;
              setDeleteTargetId(params.row.id as string);
              setDeleteTargetName(params.row.name || "this template");
            }}
          />
        );
      },
    },
  ];

  const title = organization?.name
    ? `${organization.name} Templates`
    : "Templates";

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h4" fontWeight={700}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Templates available for this organisation.
          </Typography>
        </Box>
        {(organizationRole === "organizer" || organizationRole === "admin") && (
          <Button
            variant="contained"
            onClick={() => {
              setSelectedTemplateId(null);
              setCreateOpen(true);
            }}
            disabled={!id}
          >
            Create template
          </Button>
        )}
      </Box>
      <Paper sx={{ height: 520 }}>
        {isLoading ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 240,
            }}
          >
            <CircularProgress size={32} />
          </Box>
        ) : error ? (
          <Box sx={{ p: 3 }}>
            <Typography color="error">{error}</Typography>
          </Box>
        ) : (
          <DataGrid
            rows={templates}
            columns={columns}
            autoHeight
            disableRowSelectionOnClick
            onCellClick={(params: GridCellParams) => {
              if (params.field === "actions") return;
              if (
                organizationRole !== "admin" &&
                params.row.ownerId !== user?.id
              )
                return;
              handleEditTemplate(params.row.id as string);
            }}
            initialState={{
              pagination: { paginationModel: { pageSize: 25, page: 0 } },
            }}
            pageSizeOptions={[10, 25, 50]}
            sx={{
              border: "none",
              "& .MuiDataGrid-row": {
                cursor: "pointer",
              },
              "& .MuiDataGrid-cell[data-field='actions']": {
                cursor: "default",
              },
            }}
          />
        )}
      </Paper>
      {id && (
        <CreateOrEditTemplateModal
          open={createOpen}
          organizationId={id}
          templateId={selectedTemplateId}
          onClose={() => {
            setCreateOpen(false);
            setSelectedTemplateId(null);
          }}
        />
      )}
      <ConfirmActionDialog
        open={Boolean(deleteTargetId)}
        title="Delete template"
        description={`Delete ${deleteTargetName}? This cannot be undone.`}
        confirmLabel="Delete"
        onClose={() => {
          setDeleteTargetId(null);
          setDeleteTargetName("");
        }}
        onConfirm={async () => {
          if (!id || !deleteTargetId) return;
          await deleteTemplateAsync({
            organizationId: id,
            templateId: deleteTargetId,
          });
          setDeleteTargetId(null);
          setDeleteTargetName("");
        }}
      />
    </Stack>
  );
}

export default TemplatesPage;
