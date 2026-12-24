# code-immediate-backend

This is an api of the code immediate backend, the database uses MonogoDB.

## Features

- RESTful routing
- Models with proper relationships
- Controllers/Models etc with proper separation of concerns
- JWT Authentication
- RESTful errors

## Requirements

- Node.js 22.22.1 or later (required by the lint and commit hook tooling)

## Routes List:

### User

| Method | URI                   | Action                                 |
| ------ | --------------------- | -------------------------------------- |
| `POST` | `api/login`           | `controllers\user-controller@login`    |
| `GET`  | `api/github`          | `auth redirect`                        |
| `GET`  | `api/github/callback` | `controllers\user-controller@github`   |
| `POST` | `api/register`        | `controllers\user-controller@register` |
| `POST` | `api/logout`          | `controllers\user-controller@logout`   |

### Code

| Method   | URI             | Action                                    |
| -------- | --------------- | ----------------------------------------- |
| `GET`    | `api/code`      | `controllers\code-controller@getCodeList` |
| `POST`   | `api/code`      | `controllers\code-controller@postCode`    |
| `GET`    | `api/code/{id}` | `controllers\code-controller@getCode`     |
| `PUT`    | `api/code/{id}` | `controllers\code-controller@updateCode`  |
| `DELETE` | `api/code/{id}` | `controllers\code-controller@deleteCode`  |

### Project formats

`POST` and `PUT` take a `codeContent` field: a JSON string in one of two formats.

| Format    | `schemaVersion` | Content                                                |
| --------- | --------------- | ------------------------------------------------------ |
| File tree | `2`             | `files: [{ path, content }]`                           |
| Legacy    | omitted         | `HTML`, `CSS`, `JS`, `VUE` (kept for the old frontend) |

- Saving a legacy project in the file tree format removes its four panes. A file tree project cannot be overwritten with the legacy format.
- `GET api/code` returns `id`, `title`, `codeTemplate` and `schemaVersion` for file tree projects, without `files`. Legacy projects still include the four panes.

### Update errors

| Case                                                 | Response                               |
| ---------------------------------------------------- | -------------------------------------- |
| Project does not exist                               | `404`, `code: PROJECT_NOT_FOUND`       |
| Project belongs to another user                      | `403`, `code: PROJECT_FORBIDDEN`       |
| Legacy format sent to a project saved as a file tree | `409`, `code: PROJECT_FORMAT_OUTDATED` |

`GET` and `DELETE` also return `404`, `code: PROJECT_NOT_FOUND` when the id is malformed. For a well-formed id that does not exist, `GET` returns `200` with `resultMap.code` set to `null`, and `DELETE` returns `200`.

### Limits

| Limit                 | Value               | Response when exceeded                |
| --------------------- | ------------------- | ------------------------------------- |
| Request body          | 1MB                 | `413`, `code: PAYLOAD_TOO_LARGE`      |
| Projects per user     | 50                  | `403`, `code: PROJECT_LIMIT_EXCEEDED` |
| Files per project     | 200                 | `400`                                 |
| Size of a file        | 200KB (UTF-8 bytes) | `400`                                 |
| Length of a file path | 255 characters      | `400`                                 |

File paths are relative and separated by `/`. Absolute paths, backslashes, duplicate paths and `.`, `..` or empty segments are rejected with `400`.
